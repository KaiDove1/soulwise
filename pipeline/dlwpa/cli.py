"""Command line: python -m dlwpa.cli <command>. `daily` is what the scheduled job runs."""
import argparse
import datetime as dt
import shutil
import time
from . import config as C, lake, assets


def days_ending(end: str, n: int):
    e = dt.date.fromisoformat(end)
    return [(e - dt.timedelta(days=i)).isoformat() for i in range(n - 1, -1, -1)]


def log(msg):
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def cmd_extract(days):
    man, con = lake.manifest(), lake.connect()
    for day in days:
        if (C.RAW / day / "_done.json").exists():
            continue
        n = lake.extract_day(day, man, con)
        log(f"extracted {day} ({n} lake files)")


def cmd_score(days, keep_scored, drop_raw=False):
    from .model import Scorer
    from .score import score_day
    sc = Scorer()
    for day in days:
        if (C.CELLS / day / "main.parquet").exists():
            continue
        score_day(day, sc, keep_scored=keep_scored, log=log)
        if drop_raw:
            shutil.rmtree(C.RAW / day, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["extract", "train", "score", "aggregate", "validate", "backfill", "daily"])
    ap.add_argument("--end", help="last UTC day, YYYY-MM-DD (default: newest complete day in the lake)")
    ap.add_argument("--days", type=int, default=1)
    ap.add_argument("--train-days", type=int, default=7)
    ap.add_argument("--no-scored", action="store_true", help="do not keep per-purchase files (CI)")
    ap.add_argument("--retrain", action="store_true")
    ap.add_argument("--max-new-days", type=int, default=0, help="score at most this many missing days per run, newest first")
    a = ap.parse_args()
    end = a.end or lake.latest_complete_day()
    days = days_ending(end, a.days)
    if a.cmd == "extract":
        cmd_extract(days)
    elif a.cmd == "train":
        from . import model
        assets.refresh()
        cmd_extract(days)
        model.train(days, log)
    elif a.cmd == "score":
        cmd_score(days, not a.no_scored)
    elif a.cmd == "aggregate":
        from . import aggregate
        aggregate.run(end, log)
    elif a.cmd == "validate":
        from . import validate
        validate.run(log)
    elif a.cmd in ("backfill", "daily"):
        # daily: score any missing day in the window, retrain when asked or when no model exists
        from . import model, aggregate
        assets.refresh()
        need_model = a.retrain or not (C.MODELS / "fold0.txt").exists()
        if need_model:
            tdays = days_ending(end, a.train_days)
            cmd_extract(tdays)
            log(f"training on {tdays[0]}..{tdays[-1]}")
            model.train(tdays, log)
        todo = [d for d in reversed(days) if not (C.CELLS / d / "main.parquet").exists()]
        for day in todo[:a.max_new_days or None]:   # one day at a time keeps disk use flat in CI
            cmd_extract([day])
            cmd_score([day], not a.no_scored, drop_raw=a.no_scored)
        aggregate.run(end, log)


if __name__ == "__main__":
    main()
