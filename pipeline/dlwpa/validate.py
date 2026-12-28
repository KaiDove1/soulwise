"""Checks that the numbers mean what the site says. Needs per-purchase files (data/scored), so it
runs locally or on a retrain, not in the light daily job. Writes data/validation.json."""
import json
import numpy as np
import duckdb
import requests
from . import config as C
from .aggregate import Index, matched, shrink, NT, NW

MAX_DAYS = 5
MIN_DAYS = 3


def dense(ix, hero, item, tb, wb, r):
    h, i = ix.hi_fast(hero), ix.ii_fast(item)
    k = (h >= 0) & (i >= 0)
    shape = (ix.H, ix.I, NT, NW)
    flat = np.ravel_multi_index((h[k], i[k], tb[k], wb[k]), shape)
    size = int(np.prod(shape))
    rk = r[k]
    return [np.bincount(flat, weights=w, minlength=size).reshape(shape) for w in (None, rk, rk * rk)]


def lut(ids):
    m = np.full(int(max(ids)) + 2, -1)
    m[np.array(ids)] = np.arange(len(ids))
    return lambda a: np.where(a <= max(ids), m[np.minimum(a, max(ids) + 1)], -1)


def run(log=print):
    ix = Index()
    ix.hi_fast = lut(ix.h_ids)
    iid = np.array(ix.i_ids)
    ix.ii_fast = lambda a: np.where(iid[np.clip(np.searchsorted(iid, a), 0, len(iid) - 1)] == a,
                                    np.clip(np.searchsorted(iid, a), 0, len(iid) - 1), -1)
    files = sorted(C.SCORED.glob("*.parquet"))[-MAX_DAYS:]
    if len(files) < MIN_DAYS:
        # too little to judge the model on; keep the last full validation instead of replacing it
        log(f"validate: {len(files)} scored day(s) available, need {MIN_DAYS}; keeping the existing validation")
        return
    src = "[" + ",".join(f"'{f.as_posix()}'" for f in files) + "]"
    con = duckdb.connect()
    out = {"days": [f.stem for f in files]}

    # 1. model quality, out-of-fold
    q = con.execute(f"""SELECT count(*) n, avg(-(won*ln(p)+(1-won)*ln(1-p))) ll, avg((p-won)*(p-won)) brier,
        avg(((p>0.5)::INT = won)::INT) acc FROM read_parquet({src})""").fetchone()
    out["model"] = {"purchases": q[0], "log_loss": round(q[1], 4), "brier": round(q[2], 4), "accuracy": round(q[3], 4)}
    rel = con.execute(f"""SELECT floor(p*20) b, count(*) n, avg(p) p, avg(won) w FROM read_parquet({src}) GROUP BY 1 ORDER BY 1""").fetchall()
    n_all = sum(r[1] for r in rel)
    out["model"]["ece"] = round(sum(r[1] * abs(r[2] - r[3]) for r in rel) / n_all, 4)
    out["reliability"] = [[round(r[2], 4), round(r[3], 4), r[1]] for r in rel]
    out["by_minute"] = [dict(zip(["minute", "n", "accuracy", "richer_team", "ece"], r)) for r in con.execute(f"""
        WITH x AS (SELECT least(floor(t/300)*5, 40)::INT mb, floor(p*10) pb, p, won, lead FROM read_parquet({src})),
        e AS (SELECT mb, pb, count(*) n, abs(avg(p)-avg(won)) gap FROM x GROUP BY 1, 2),
        ee AS (SELECT mb, sum(n*gap)/sum(n) ece FROM e GROUP BY 1)
        SELECT mb, count(*), round(avg(((p>0.5)::INT = won)::INT), 4),
               round(avg(CASE WHEN lead = 0 THEN 0.5 WHEN (lead > 0)::INT = won THEN 1 ELSE 0 END), 4), round(any_value(ece), 4)
        FROM x JOIN ee USING (mb) GROUP BY mb ORDER BY mb""").fetchall()]
    log(f"model: {out['model']}")

    # 2. negative control: residual by item cost, ignoring which item it was. Should be ~0.
    out["tier_residual"] = [{"tier": t, "n": n, "mean_pp": round(m * 100, 3), "se_pp": round(s * 100, 3)}
        for t, n, m, s in con.execute(f"""SELECT CASE WHEN c.cost IS NULL THEN 0 ELSE c.tier END, count(*), avg(won-p),
            stddev(won-p)/sqrt(count(*)) FROM read_parquet({src}) s
            LEFT JOIN (SELECT unnest($1) id, unnest($2) tier, 1 cost) c ON s.item = c.id GROUP BY 1 ORDER BY 1""",
            [ix.i_ids, [int(t) for t in ix.tier]]).fetchall()]
    log(f"tier residuals (pp): {[(r['tier'], r['mean_pp']) for r in out['tier_residual']]}")

    # 3. design effect: purchases of one item by one team share an outcome
    de = con.execute(f"""WITH c AS (SELECT item, match_id, team, sum(won-p) s, count(*) k, sum((won-p)*(won-p)) s2
            FROM read_parquet({src}) GROUP BY 1, 2, 3)
        SELECT sum(s*s) / sum(s2) FROM c""").fetchone()[0]
    out["design_effect"] = round(float(max(de, 1.0)), 3)
    log(f"design effect: {out['design_effect']}")

    # 4. placebo and split-half on real arrays
    # a quarter of matches is plenty here and keeps memory modest
    a = con.execute(f"SELECT hero, item, t, p, won, match_id FROM read_parquet({src}) WHERE match_id % 4 = 0").fetchnumpy()
    r = (a["won"] - a["p"]).astype(np.float64)
    tb = np.searchsorted(np.array(C.TIME_EDGES_S[1:-1]), a["t"], "right")
    wb = np.searchsorted(np.array(C.WP_EDGES[1:-1]), a["p"], "right")
    hero, item = a["hero"].astype(np.int64), a["item"].astype(np.int64)
    D = out["design_effect"]

    def item_z(it, mask=None):
        m = slice(None) if mask is None else mask
        N, SR, SR2 = dense(ix, hero[m], it[m], tb[m], wb[m], r[m])
        e, v, n = matched(ix, N, SR, SR2, (0, 2, 3))
        return e, np.sqrt(v * D), n

    e, s, n = item_z(item)
    big = np.isfinite(e) & (n >= 2000)
    z_real = e[big] / s[big]
    # placebo: shuffle item labels inside each stratum, so any "effect" left is noise or leakage
    ii = ix.ii_fast(item)
    tier = np.where(ii >= 0, ix.tier[np.maximum(ii, 0)], 0)
    key = ((hero * 8 + tier) * 8 + tb) * 8 + wb
    rng = np.random.default_rng(1)
    o1 = np.lexsort((rng.random(len(key)), key))
    o2 = np.lexsort((rng.random(len(key)), key))
    shuffled = np.empty_like(item)
    shuffled[o1] = item[o2]
    ep, sp_, np_ = item_z(shuffled)
    zp = ep[big] / sp_[big]
    out["placebo"] = {"items": int(big.sum()), "real_sd_pp": round(float(np.std(e[big]) * 100), 3),
                      "placebo_sd_pp": round(float(np.std(ep[big]) * 100), 3),
                      "real_share_abs_z_gt_2": round(float(np.mean(np.abs(z_real) > 1.96)), 3),
                      "placebo_share_abs_z_gt_2": round(float(np.mean(np.abs(zp) > 1.96)), 3)}
    half = (a["match_id"].astype(np.int64) // 3) % 2 == 0
    e1, _, n1 = item_z(item, half)
    e2, _, n2 = item_z(item, ~half)
    ok = np.isfinite(e1) & np.isfinite(e2) & (n1 >= 1000) & (n2 >= 1000)
    out["split_half"] = {"items": int(ok.sum()), "pearson": round(float(np.corrcoef(e1[ok], e2[ok])[0, 1]), 3)}
    log(f"placebo: {out['placebo']}  split-half: {out['split_half']}")

    # 5. agreement with deadlock-api's own experimental WPA endpoint (an independent implementation)
    try:
        rows = requests.get(f"{C.API}/v1/analytics/item-wpa-stats", headers=C.UA, timeout=120).json()
        theirs = {int(x["item_id"]): float(x["wpa"]) for x in rows if x.get("wpa") is not None}
        pairs = [(e[k], theirs[i]) for k, i in enumerate(ix.i_ids) if big[k] and i in theirs]
        if len(pairs) >= 20:
            x, y = np.array(pairs).T
            rk = lambda v: np.argsort(np.argsort(v))
            out["external"] = {"items": len(pairs), "spearman": round(float(np.corrcoef(rk(x), rk(y))[0, 1]), 3)}
            log(f"vs deadlock-api WPA: {out['external']}")
    except Exception as ex:
        log(f"external comparison skipped: {ex}")
    (C.DATA / "validation.json").write_text(json.dumps(out, indent=1))
