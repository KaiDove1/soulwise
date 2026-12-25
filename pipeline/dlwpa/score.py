"""Score every shop purchase of a day and reduce it to small summary cells."""
import numpy as np
import duckdb
import pyarrow as pa
import pyarrow.parquet as pq
from . import config as C, features as F
from .model import Scorer, fold_of

CHUNK = 1_500_000


def _case(col, edges):
    return "CASE " + " ".join(f"WHEN {col} < {e} THEN {i}" for i, e in enumerate(edges[1:])) + f" ELSE {len(edges) - 2} END"


BAND_SQL = "CASE WHEN badge = 0 THEN 0 " + " ".join(
    f"WHEN badge < {e} THEN {i + 1}" for i, e in enumerate(C.BAND_EDGES)) + f" ELSE {len(C.BAND_EDGES) + 1} END"


def score_day(day: str, scorer: Scorer, keep_scored=True, log=print):
    tables, heroes, n_matches = [], [], 0
    for part in range(C.DAY_PARTS):
        d = F.load_day(day, part, C.DAY_PARTS)
        if d.n_matches == 0:
            continue
        n = len(d.b_pid)
        p = np.empty(n, np.float32)
        lead = np.empty(n, np.int8)
        for a in range(0, n, CHUNK):
            sl = slice(a, a + CHUNK)
            X = F.build(d, d.b_pid[sl], d.b_t[sl], d.b_cost[sl])
            p[sl] = scorer.predict(X, fold_of(d.match_id[d.b_pid[sl]]))
            lead[sl] = np.sign(X[:, 4])
        pid = d.b_pid
        m, team = pid // 12, (pid % 12) // 6
        enemies = d.hero.reshape(d.n_matches, 2, 6)[m, 1 - team]
        tables.append(pa.table({
            "match_id": d.match_id[pid], "team": team.astype(np.int8), "hero": d.hero[pid].astype(np.int16),
            "item": d.b_item, "t": d.b_t.astype(np.int32), "p": p, "won": d.won[pid],
            "badge": d.badge[pid].astype(np.int16), "lead": lead,
            **{f"e{i + 1}": enemies[:, i].astype(np.int16) for i in range(6)}}))
        heroes.append(pa.table({"hero": d.hero.astype(np.int16), "won": d.won, "badge": d.badge.astype(np.int16)}))
        n_matches += d.n_matches
        del d
    if not tables:
        log(f"  {day}: no matches")
        return 0
    tbl, n = pa.concat_tables(tables), sum(len(t) for t in tables)
    out = C.CELLS / day
    out.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect()
    con.register("s", tbl)
    con.execute(f"""CREATE TEMP TABLE x AS SELECT *, won - p AS r, {BAND_SQL} AS band,
        {_case('t', C.TIME_EDGES_S)} AS tb, {_case('p', C.WP_EDGES)} AS wb FROM s""")
    con.execute(f"""COPY (SELECT band, hero, item, tb, wb, count(*) AS n, sum(won) AS wins, sum(p) AS sp,
        sum(r) AS sr, sum(r * r) AS sr2, sum(t) AS st FROM x GROUP BY ALL)
        TO '{(out / "main.parquet").as_posix()}' (FORMAT parquet, COMPRESSION zstd)""")
    con.execute(f"""COPY (SELECT band, hero, item, enemy, count(*) AS n, sum(r) AS sr, sum(r * r) AS sr2 FROM
        (SELECT band, hero, item, r, unnest([e1, e2, e3, e4, e5, e6]) AS enemy FROM x) GROUP BY ALL)
        TO '{(out / "vs.parquet").as_posix()}' (FORMAT parquet, COMPRESSION zstd)""")
    hb = pa.concat_tables(heroes)
    con.register("hb", hb)
    con.execute(f"""COPY (SELECT {BAND_SQL} AS band, hero, count(*) AS n, sum(won) AS wins FROM hb GROUP BY ALL)
        TO '{(out / "hero.parquet").as_posix()}' (FORMAT parquet, COMPRESSION zstd)""")
    if keep_scored:
        C.SCORED.mkdir(parents=True, exist_ok=True)
        pq.write_table(tbl, C.SCORED / f"{day}.parquet", compression="zstd")
    log(f"  {day}: {n_matches:,} matches, {n:,} purchases scored")
    return n_matches
