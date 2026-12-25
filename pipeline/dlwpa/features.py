"""Turn a day of raw match rows into numpy arrays, and build pre-purchase game-state features.

Every feature uses only information from strictly before the purchase second: the last net-worth
snapshot, exact inventory value from earlier purchase events, and earlier deaths and objectives.
The focal player is the buyer; "own" is the buyer's team.
"""
import numpy as np
import duckdb
from . import config as C, assets

T = 100_000          # > any game time in seconds; used to pack (group, time) into one sortable key
S_MAX = 24           # snapshots kept per match
OBJ_CLASSES = ["t1", "t2", "barracks", "shield", "titan"]


class CumIndex:
    """Sum of weights over earlier events in the same group, by binary search."""

    def __init__(self, group, t, w=None):
        key = group.astype(np.int64) * T + np.minimum(t.astype(np.int64), T - 1)
        order = np.argsort(key, kind="stable")
        self.key = key[order]
        w = np.ones(len(key)) if w is None else w.astype(np.float64)
        self.cs = np.concatenate([[0.0], np.cumsum(w[order])])

    def before(self, qgroup, qt):
        g = qgroup.astype(np.int64) * T
        hi = np.searchsorted(self.key, g + qt, "left")
        lo = np.searchsorted(self.key, g, "left")
        return self.cs[hi] - self.cs[lo]

    def last_time(self, qgroup, qt):
        """Time of the latest earlier event in the group, NaN if none."""
        g = qgroup.astype(np.int64) * T
        hi = np.searchsorted(self.key, g + qt, "left")
        lo = np.searchsorted(self.key, g, "left")
        out = np.full(len(qt), np.nan)
        m = hi > lo
        out[m] = self.key[hi[m] - 1] % T
        return out


class Day:
    pass


def load_day(day: str, part: int = 0, nparts: int = 1) -> Day:
    """Arrays for one day. nparts > 1 loads only the matches with match_id % nparts == part, to bound memory."""
    con = duckdb.connect()
    con.execute("SET enable_progress_bar=false")
    src = (C.RAW / day / "*.parquet").as_posix()
    con.execute(f"""CREATE TEMP TABLE raw AS SELECT * FROM read_parquet('{src}')
        QUALIFY row_number() OVER (PARTITION BY match_id, player_slot ORDER BY account_id) = 1""")
    con.execute(f"""CREATE TEMP TABLE ok AS SELECT match_id FROM raw WHERE match_id % {nparts} = {part} GROUP BY 1
        HAVING count(*) = 12 AND sum(team) = 6 AND max(abandon_t) = 0
           AND min(len(s_t)) >= 2 AND min(len(s_t)) = max(len(s_t))""")
    con.execute("""CREATE TEMP TABLE P AS SELECT r.*, dense_rank() OVER (ORDER BY r.match_id) - 1 AS mi,
        row_number() OVER (PARTITION BY r.match_id ORDER BY team, player_slot) - 1 AS pj
        FROM raw r JOIN ok USING (match_id)""")
    d = Day()
    d.day = day
    p = con.execute("""SELECT match_id, hero_id, won, player_slot, duration_s, account_id,
        coalesce(average_badge, 0) AS badge FROM P ORDER BY mi, pj""").fetchnumpy()
    d.n_players = len(p["match_id"])
    d.n_matches = d.n_players // 12
    if d.n_matches == 0:
        return d
    d.match_id = p["match_id"].astype(np.int64)
    d.hero = p["hero_id"].astype(np.int32)
    d.won = p["won"].astype(np.int8)
    d.slot = p["player_slot"].astype(np.int64)
    d.account = p["account_id"].astype(np.int64)
    d.badge = p["badge"].astype(np.float32)
    d.duration = p["duration_s"].astype(np.int32)

    s = con.execute("""SELECT mi * 12 + pj AS pid, unnest(s_t) AS t, unnest(s_nw) AS nw, unnest(s_lvl) AS lvl,
        generate_subscripts(s_t, 1) AS k FROM P""").fetchnumpy()
    keep = s["k"] <= S_MAX
    pid, k = s["pid"][keep].astype(np.int64), s["k"][keep].astype(np.int64)
    # column 0 is the start of the match (zero net worth); column k is the k-th snapshot
    d.nw = np.zeros((d.n_players, S_MAX + 1), np.float32)
    d.lvl = np.zeros((d.n_players, S_MAX + 1), np.float32)
    d.ts = np.full((d.n_players, S_MAX + 1), T, np.int64)
    d.ts[:, 0] = 0
    d.nw[pid, k] = s["nw"][keep]
    d.lvl[pid, k] = s["lvl"][keep]
    d.ts[pid, k] = s["t"][keep]
    d.mts = d.ts[0::12]                                         # snapshot times per match
    nw_t = d.nw.reshape(d.n_matches, 2, 6, S_MAX + 1)
    d.team_nw, d.team_nw_max = nw_t.sum(2), nw_t.max(2)
    d.team_lvl = d.lvl.reshape(d.n_matches, 2, 6, S_MAX + 1).sum(2)

    it = con.execute("""SELECT mi * 12 + pj AS pid, unnest(it_t) AS t, unnest(it_id) AS item,
        unnest(it_sold) AS sold FROM P""").fetchnumpy()
    cat = assets.items()
    ids = np.array(sorted(cat), dtype=np.int64)
    costs = np.array([cat[i]["cost"] for i in ids], dtype=np.float32)
    item = it["item"].astype(np.int64)
    pos = np.clip(np.searchsorted(ids, item), 0, len(ids) - 1)
    shop = ids[pos] == item
    d.b_pid = it["pid"][shop].astype(np.int64)
    d.b_t = np.minimum(it["t"][shop].astype(np.int64), T - 1)
    d.b_item = item[shop]
    d.b_cost = costs[pos[shop]]
    sold = it["sold"][shop].astype(np.int64)
    gone = sold > 0
    d.inv_p = (CumIndex(d.b_pid, d.b_t, d.b_cost), CumIndex(d.b_pid[gone], sold[gone], d.b_cost[gone]))
    tg = d.b_pid // 6
    d.inv_t = (CumIndex(tg, d.b_t, d.b_cost), CumIndex(tg[gone], sold[gone], d.b_cost[gone]))

    de = con.execute("""SELECT mi * 12 + pj AS pid, mi, unnest(d_t) AS t, unnest(d_dur) AS dur,
        unnest(d_killer) AS killer FROM P""").fetchnumpy()
    v, dt_, dur = de["pid"].astype(np.int64), de["t"].astype(np.int64), de["dur"].astype(np.int64)
    d.death_p, d.death_t = CumIndex(v, dt_), CumIndex(v // 6, dt_)
    d.resp_p, d.resp_t = CumIndex(v, dt_ + dur), CumIndex(v // 6, dt_ + dur)
    slot_key = np.repeat(np.arange(d.n_matches), 12) * 64 + d.slot
    order = np.argsort(slot_key)
    kk = de["mi"].astype(np.int64) * 64 + de["killer"].astype(np.int64)
    kp = np.clip(np.searchsorted(slot_key[order], kk), 0, d.n_players - 1)
    hit = slot_key[order][kp] == kk
    d.kill_p = CumIndex(order[kp[hit]], dt_[hit])

    ob = con.execute("""SELECT mi, unnest(obj_t) AS t, unnest(obj_name) AS name, unnest(obj_team) AS team
        FROM P WHERE pj = 0""").fetchnumpy()
    live = ob["t"] > 0
    name = np.asarray(ob["name"])[live].astype(str)
    cls = np.full(len(name), 4)
    for i, pre in enumerate(["Tier1", "Tier2", "BarrackBoss", "TitanShield"]):
        cls[np.char.startswith(name, pre)] = i
    og = ob["mi"][live].astype(np.int64) * 2 + (np.asarray(ob["team"])[live].astype(str) == "Team1")
    d.obj = [CumIndex(og[cls == c], ob["t"][live][cls == c]) for c in range(5)]
    mb = con.execute("SELECT mi, unnest(mb_t) AS t, unnest(mb_team) AS team FROM P WHERE pj = 0").fetchnumpy()
    d.mb = CumIndex(mb["mi"].astype(np.int64) * 2 + (np.asarray(mb["team"]).astype(str) == "Team1"), mb["t"])

    hs = [h["id"] for h in assets.heroes()]
    hpos = {h: i for i, h in enumerate(hs)}
    hi = np.array([hpos.get(int(h), -1) for h in d.hero])
    d.hero_hot = np.zeros((d.n_matches * 2, len(hs)), np.float32)
    okh = hi >= 0
    d.hero_hot[(np.arange(d.n_players) // 6)[okh], hi[okh]] = 1
    return d


def feature_names():
    names = ["t", "snap_age", "own_nw", "enemy_nw", "nw_diff", "own_nw_growth", "enemy_nw_growth",
             "own_nw_max", "enemy_nw_max", "own_lvl", "enemy_lvl", "focal_nw", "focal_nw_growth", "focal_lvl",
             "own_inv", "enemy_inv", "focal_inv", "own_deaths", "enemy_deaths", "focal_deaths", "focal_kills",
             "own_dead", "enemy_dead", "focal_dead"]
    names += [f"own_lost_{c}" for c in OBJ_CLASSES] + [f"enemy_lost_{c}" for c in OBJ_CLASSES]
    names += ["own_mb", "enemy_mb", "own_mb_age", "enemy_mb_age", "badge", "buy_cost", "focal_hero"]
    hs = [h["id"] for h in assets.heroes()]
    return names + [f"own_h{h}" for h in hs] + [f"enemy_h{h}" for h in hs]


def build(d: Day, pid, t, cost):
    """Feature matrix (float32) for purchase events: buyer index, purchase second, item cost."""
    pid, t = pid.astype(np.int64), t.astype(np.int64)
    m, team = pid // 12, (pid % 12) // 6
    own, enemy = m * 2 + team, m * 2 + (1 - team)
    k = np.maximum((d.mts[m] < t[:, None]).sum(1) - 1, 0)   # index of the last snapshot before t
    kp = np.maximum(k - 1, 0)
    cols = [t, t - d.mts[m, k]]
    o_nw, e_nw = d.team_nw[m, team, k], d.team_nw[m, 1 - team, k]
    cols += [o_nw, e_nw, o_nw - e_nw, o_nw - d.team_nw[m, team, kp], e_nw - d.team_nw[m, 1 - team, kp],
             d.team_nw_max[m, team, k], d.team_nw_max[m, 1 - team, k],
             d.team_lvl[m, team, k], d.team_lvl[m, 1 - team, k],
             d.nw[pid, k], d.nw[pid, k] - d.nw[pid, kp], d.lvl[pid, k]]
    inv = lambda ix, g: ix[0].before(g, t) - ix[1].before(g, t)
    cols += [inv(d.inv_t, own), inv(d.inv_t, enemy), inv(d.inv_p, pid)]
    od, ed, fd = d.death_t.before(own, t), d.death_t.before(enemy, t), d.death_p.before(pid, t)
    cols += [od, ed, fd, d.kill_p.before(pid, t),
             od - d.resp_t.before(own, t), ed - d.resp_t.before(enemy, t), fd - d.resp_p.before(pid, t)]
    cols += [ix.before(own, t) for ix in d.obj] + [ix.before(enemy, t) for ix in d.obj]
    cols += [d.mb.before(own, t), d.mb.before(enemy, t),
             t - d.mb.last_time(own, t), t - d.mb.last_time(enemy, t)]
    badge = d.badge[pid].astype(np.float32).copy()
    badge[badge == 0] = np.nan
    cols += [badge, cost, d.hero[pid]]
    base = np.stack([np.asarray(c, dtype=np.float32) for c in cols], axis=1)
    return np.concatenate([base, d.hero_hot[own], d.hero_hot[enemy]], axis=1)
