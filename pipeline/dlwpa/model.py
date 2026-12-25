"""Cross-fitted, calibrated win-probability model.

Matches are split into folds by match_id. The model that scores fold k never saw fold k, so the
residual (won - predicted) of every purchase is out-of-sample.
"""
import json
import numpy as np
import lightgbm as lgb
from sklearn.isotonic import IsotonicRegression
from . import config as C, features as F

PARAMS = dict(objective="binary", learning_rate=0.06, num_leaves=127, min_data_in_leaf=300,
              feature_fraction=0.6, bagging_fraction=0.8, bagging_freq=1, lambda_l2=5.0,
              max_bin=127, verbose=-1, num_threads=0)
ROUNDS = 500


def fold_of(match_id):
    return (match_id.astype(np.int64) // 7) % C.N_FOLDS


def sample_day(d, frac, rng):
    """Random purchase events from one day: features, label, fold."""
    n = len(d.b_pid)
    take = rng.random(n) < frac
    pid, t, cost = d.b_pid[take], d.b_t[take], d.b_cost[take]
    return F.build(d, pid, t, cost), d.won[pid].astype(np.float32), fold_of(d.match_id[pid])


def train(days, log=print):
    rng = np.random.default_rng(7)
    target = C.TRAIN_ROWS_PER_FOLD * C.N_FOLDS / max(len(days), 1)
    X, y, f = [], [], []
    for day in days:
        d = F.load_day(day, 0, C.DAY_PARTS)       # one slice of the day is plenty to sample from
        if d.n_matches == 0:
            continue
        a, b, c = sample_day(d, min(1.0, target / max(len(d.b_pid), 1)), rng)
        X.append(a); y.append(b); f.append(c)
        log(f"  sampled {day}: {len(b):,} purchases from {d.n_matches:,} matches")
    X, y, f = np.concatenate(X), np.concatenate(y), np.concatenate(f)
    names = F.feature_names()
    cat = [names.index("focal_hero")]
    C.MODELS.mkdir(parents=True, exist_ok=True)
    for k in range(C.N_FOLDS):
        tr = f != k                              # train on the other fold(s), apply to fold k
        idx = np.flatnonzero(tr)
        cal = idx[rng.random(len(idx)) < 0.15]   # held out for calibration
        fit = np.setdiff1d(idx, cal)
        booster = lgb.train(PARAMS, lgb.Dataset(X[fit], y[fit], feature_name=names, categorical_feature=cat),
                            ROUNDS)
        iso = IsotonicRegression(y_min=0.005, y_max=0.995, out_of_bounds="clip").fit(booster.predict(X[cal]), y[cal])
        booster.save_model(str(C.MODELS / f"fold{k}.txt"))
        (C.MODELS / f"fold{k}.cal.json").write_text(json.dumps(
            {"x": iso.X_thresholds_.tolist(), "y": iso.y_thresholds_.tolist()}))
        p = np.clip(iso.predict(booster.predict(X[~tr])), 1e-4, 1 - 1e-4)
        ll = float(-np.mean(y[~tr] * np.log(p) + (1 - y[~tr]) * np.log(1 - p)))
        log(f"  fold {k}: fit {len(fit):,} rows, out-of-fold log loss {ll:.4f}, acc {np.mean((p > .5) == y[~tr]):.4f}")
    (C.MODELS / "meta.json").write_text(json.dumps({"days": days, "rows": int(len(y)), "features": names}))


class Scorer:
    def __init__(self):
        self.boosters = [lgb.Booster(model_file=str(C.MODELS / f"fold{k}.txt")) for k in range(C.N_FOLDS)]
        self.cal = [json.loads((C.MODELS / f"fold{k}.cal.json").read_text()) for k in range(C.N_FOLDS)]

    def predict(self, X, fold):
        p = np.empty(len(X), np.float32)
        for k in range(C.N_FOLDS):
            m = fold == k
            if m.any():
                p[m] = np.interp(self.boosters[k].predict(X[m]), self.cal[k]["x"], self.cal[k]["y"])
        return p
