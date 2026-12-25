"""Pull one UTC day of matches from the deadlock-api data lake, keeping only the columns we use."""
import datetime as dt
import json
import duckdb
import requests
from . import config as C

COLS = '''match_id, epoch(start_time)::BIGINT AS st, duration_s, match_mode::VARCHAR AS match_mode,
 average_badge, "objectives.destroyed_time_s" AS obj_t, "objectives.team_objective"::VARCHAR[] AS obj_name,
 "objectives.team"::VARCHAR[] AS obj_team, "mid_boss.team_claimed"::VARCHAR[] AS mb_team,
 "mid_boss.destroyed_time_s" AS mb_t, account_id, player_slot, (team::VARCHAR = 'Team1')::UTINYINT AS team,
 hero_id, abandon_match_time_s AS abandon_t, won::UTINYINT AS won,
 "death_details.game_time_s" AS d_t, "death_details.death_duration_s" AS d_dur,
 "death_details.killer_player_slot" AS d_killer,
 "items.game_time_s" AS it_t, "items.item_id" AS it_id, "items.sold_time_s" AS it_sold, "items.flags" AS it_flags,
 "stats.time_stamp_s" AS s_t, "stats.net_worth" AS s_nw, "stats.level" AS s_lvl'''


def manifest():
    return requests.get(C.LAKE_MANIFEST, headers=C.UA, timeout=60).json()


def connect():
    con = duckdb.connect()
    con.execute("INSTALL vortex; LOAD vortex; INSTALL httpfs; LOAD httpfs; SET TimeZone='UTC'; SET enable_progress_bar=false")
    return con


def day_bounds(day: str):
    d0 = int(dt.datetime.fromisoformat(day).replace(tzinfo=dt.timezone.utc).timestamp())
    return d0, d0 + 86400


def latest_complete_day(man=None) -> str:
    """Newest UTC day the lake covers, with a 12 h margin so late-arriving matches are included."""
    man = man or manifest()
    hi = max(f.get("hi", 0) for f in man["tables"]["match_player"]["files"])
    newest = dt.datetime.fromtimestamp(hi, dt.timezone.utc) - dt.timedelta(hours=12)
    return (newest.date() - dt.timedelta(days=1)).isoformat()


def extract_day(day: str, man=None, con=None) -> int:
    """Write data/raw/<day>/part-*.parquet. Resumable: finished parts are skipped. Returns part count."""
    man = man or manifest()
    con = con or connect()
    d0, d1 = day_bounds(day)
    # Base files are sorted by match and carry a start-time range. Residual and delta files hold
    # recently ingested rows and are keyed by ingest time (lo..hi), so take any that could hold the day.
    files = [f for f in man["tables"]["match_player"]["files"]
             if (f["kind"] == "base" and f["max_start_time"] >= d0 and f["min_start_time"] < d1)
             or (f["kind"] != "base" and f["hi"] >= d0 and f["lo"] < d1 + 36 * 3600)]
    out = C.RAW / day
    out.mkdir(parents=True, exist_ok=True)
    keep = set()
    for f in files:
        name = f["key"].split("/")[-1].replace(".vortex", ".parquet")
        keep.add(name)
        dest = out / name
        if dest.exists():
            continue
        url = man["public_url"] + "/" + f["key"]
        tmp = dest.with_suffix(".tmp")
        con.execute(f"""COPY (SELECT {COLS} FROM read_vortex('{url}')
            WHERE game_mode::VARCHAR = 'Normal' AND match_mode::VARCHAR IN ('Ranked','Unranked')
              AND match_outcome::VARCHAR = 'TeamWin' AND coalesce(not_scored, false) = false
              AND duration_s >= {C.MIN_DURATION_S}
              AND epoch(start_time) >= {d0} AND epoch(start_time) < {d1})
            TO '{tmp.as_posix()}' (FORMAT parquet, COMPRESSION zstd)""")
        tmp.replace(dest)
    for p in out.glob("*.parquet"):   # parts from an older manifest generation would double-count
        if p.name not in keep:
            p.unlink()
    (out / "_done.json").write_text(json.dumps({"files": len(files), "manifest": man["version"]}))
    return len(files)
