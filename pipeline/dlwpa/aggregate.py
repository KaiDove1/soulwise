"""Roll day cells up into the JSON the website reads.

Headline number: matched WPA. For each purchase we already have a residual (won minus the model's
pre-buy win probability). Within a stratum of hero x item tier x purchase-time bucket x pre-buy
win-probability bucket, an item's mean residual is compared with the mean residual of every other
item bought in that stratum. Strata are combined weighted by the item's purchases, then shrunk:
item -> item x hero -> item x hero x situation.
"""
import datetime as dt
import json
import shutil
import numpy as np
import duckdb
from . import config as C, assets

NT, NW = len(C.TIME_LABELS), len(C.WP_LABELS)
DEFF_DEFAULT = 1.15      # variance inflation for purchases sharing a match; refined by validate


class Index:
    def __init__(self):
        self.heroes = assets.heroes()
        self.items = assets.items()
        self.h_ids = [h["id"] for h in self.heroes]
        self.i_ids = sorted(self.items)
        self.hpos = {h: i for i, h in enumerate(self.h_ids)}
        self.ipos = {i: k for k, i in enumerate(self.i_ids)}
        self.tier = np.array([self.items[i]["tier"] for i in self.i_ids])
        self.H, self.I = len(self.h_ids), len(self.i_ids)

    def hi(self, a):
        return np.array([self.hpos.get(int(x), -1) for x in a])

    def ii(self, a):
        return np.array([self.ipos.get(int(x), -1) for x in a])


def deff():
    p = C.DATA / "validation.json"
    try:
        return float(json.loads(p.read_text())["design_effect"])
    except Exception:
        return DEFF_DEFAULT


def by_tier(ix, A):
    """Sum an [..., I, ...] array (item on axis 1) over items sharing a tier, broadcast back to items."""
    out = np.zeros_like(A)
    for t in C.TIERS:
        m = ix.tier == t
        out[:, m] = A[:, m].sum(1, keepdims=True)
    return out


def matched(ix, N, SR, SR2, axes):
    """Matched WPA. N, SR, SR2 are [H, I, *strata]. `axes` are the axes summed into one estimate.
    Returns (estimate, variance, effective n); estimate is NaN where nothing could be compared."""
    No, SRo, SR2o = by_tier(ix, N) - N, by_tier(ix, SR) - SR, by_tier(ix, SR2) - SR2
    ok = (N > 0) & (No >= C.MIN_OTHERS)
    with np.errstate(divide="ignore", invalid="ignore"):
        mi, mo = SR / N, SRo / No
        vi = np.where(N > 1, np.maximum(SR2 / N - mi ** 2, 0.05), 0.25)
        vo = np.maximum(SR2o / No - mo ** 2, 0.05)
        diff = np.where(ok, mi - mo, 0.0)
        var = np.where(ok, vi / N + vo / No, 0.0)
    w = np.where(ok, N, 0.0)
    sw = w.sum(axes)
    with np.errstate(divide="ignore", invalid="ignore"):
        est = np.where(sw > 0, (w * diff).sum(axes) / sw, np.nan)
        v = np.where(sw > 0, (w ** 2 * var).sum(axes) / sw ** 2, np.nan)
    return est, v, sw


def shrink(est, var, prior_mean, prior_sd=0.0, min_tau2=1e-6):
    """Empirical-Bayes shrinkage toward prior_mean. tau^2 by method of moments, never below min_tau2.
    The posterior sd carries the prior's own uncertainty, so a tiny sample cannot look precise.
    Returns (post, sd, tau2)."""
    ok = np.isfinite(est) & np.isfinite(var) & (var > 0)
    pm = np.broadcast_to(prior_mean, est.shape)
    ps = np.broadcast_to(prior_sd, est.shape)
    ok &= np.isfinite(pm)
    if ok.sum() < 5:
        return np.where(ok, pm, np.nan), np.full(est.shape, np.nan), min_tau2
    w = 1.0 / var[ok]                       # precision weights keep noisy cells from dominating
    tau2 = max(min_tau2, float(np.sum(w * ((est[ok] - pm[ok]) ** 2 - var[ok])) / np.sum(w)))
    with np.errstate(divide="ignore", invalid="ignore"):
        b = np.where(ok, tau2 / (tau2 + var), 0.0)
        post = np.where(ok, pm + b * (est - pm), pm)
        sd = np.sqrt(np.where(ok, b * var, tau2) + (1 - b) ** 2 * np.nan_to_num(ps) ** 2)
    return post, sd, tau2


def verdict(post, sd):
    """Needs both statistical confidence and a size worth caring about (0.5 pp / 0.25 pp of win rate);
    with millions of purchases nearly everything is 'significant'."""
    z, a = abs(post / sd), abs(post)
    lvl = 2 if (z >= 1.96 and a >= 0.005) else 1 if (z >= 1.28 and a >= 0.0025) else 0
    return int(lvl if post > 0 else -lvl)


def load_cells(ix, days):
    """Dense arrays over the window: main [band, H, I, tb, wb], vs [band, H, I, enemy], hero [band, H]."""
    con = duckdb.connect()
    paths = lambda f: "[" + ",".join(f"'{(C.CELLS / d / f).as_posix()}'" for d in days) + "]"
    m = con.execute(f"""SELECT band, hero, item, tb, wb, sum(n) n, sum(wins) wins, sum(sp) sp, sum(sr) sr,
        sum(sr2) sr2, sum(st) st FROM read_parquet({paths('main.parquet')}) GROUP BY ALL""").fetchnumpy()
    h, i = ix.hi(m["hero"]), ix.ii(m["item"])
    k = (h >= 0) & (i >= 0)
    main = {}
    for f in ("n", "wins", "sp", "sr", "sr2", "st"):
        a = np.zeros((5, ix.H, ix.I, NT, NW))
        np.add.at(a, (m["band"][k], h[k], i[k], m["tb"][k], m["wb"][k]), m[f][k].astype(float))
        main[f] = a
    v = con.execute(f"""SELECT band, hero, item, enemy, sum(n) n, sum(sr) sr, sum(sr2) sr2
        FROM read_parquet({paths('vs.parquet')}) GROUP BY ALL""").fetchnumpy()
    h, i, e = ix.hi(v["hero"]), ix.ii(v["item"]), ix.hi(v["enemy"])
    k = (h >= 0) & (i >= 0) & (e >= 0)
    vs = {}
    for f in ("n", "sr", "sr2"):
        a = np.zeros((5, ix.H, ix.I, ix.H))
        np.add.at(a, (v["band"][k], h[k], i[k], e[k]), v[f][k].astype(float))
        vs[f] = a
    hb = con.execute(f"SELECT band, hero, sum(n) n, sum(wins) wins FROM read_parquet({paths('hero.parquet')}) GROUP BY ALL").fetchnumpy()
    h = ix.hi(hb["hero"])
    k = h >= 0
    hero = {f: np.zeros((5, ix.H)) for f in ("n", "wins")}
    for f in hero:
        np.add.at(hero[f], (hb["band"][k], h[k]), hb[f][k].astype(float))
    return main, vs, hero


def r2(x, scale=100.0):
    return None if x is None or not np.isfinite(x) else round(float(x) * scale, 2)


MATCHUP_TAU2 = 0.0025 ** 2   # matchup shifts are small on average; only strong evidence survives this prior


def build_view(ix, main, vs, hero, D, floors=None):
    """All estimates for one band selection. Arrays here are already summed over bands.
    `floors` are the between-cell variances found on all matches; a rank band never assumes less than
    half of those, because a thin band cannot measure them itself."""
    N, SR, SR2 = main["n"], main["sr"], main["sr2"]
    sx = (2, 3)
    DH = 1.0  # one hero buys an item about once a match, so hero-level cells have no team clustering
    fl = lambda k: 1e-6 if floors is None else max(1e-6, 0.5 * floors[k])
    tau = {}
    # level 1: item across all heroes (still matched within hero)
    e_i, v_i, n_i = matched(ix, N, SR, SR2, (0, 2, 3))
    p_i, s_i, tau["i"] = shrink(e_i, v_i * D, 0.0, 0.0, fl("i"))
    # level 2: hero x item, shrunk to the item
    e_hi, v_hi, n_hi = matched(ix, N, SR, SR2, sx)
    p_hi, s_hi, tau["hi"] = shrink(e_hi, v_hi * DH, p_i[None, :], s_i[None, :], fl("hi"))
    # level 3: situation splits, shrunk to hero x item (and to item for the all-heroes page)
    e_w, v_w, n_w = matched(ix, N, SR, SR2, (2,))
    p_w, s_w, tau["w"] = shrink(e_w, v_w * DH, p_hi[:, :, None], s_hi[:, :, None], fl("w"))
    e_t, v_t, n_t = matched(ix, N, SR, SR2, (3,))
    p_t, s_t, tau["t"] = shrink(e_t, v_t * DH, p_hi[:, :, None], s_hi[:, :, None], fl("t"))
    e_wa, v_wa, n_wa = matched(ix, N, SR, SR2, (0, 2))
    p_wa, s_wa, tau["wa"] = shrink(e_wa, v_wa * D, p_i[:, None], s_i[:, None], fl("wa"))
    e_ta, v_ta, n_ta = matched(ix, N, SR, SR2, (0, 3))
    p_ta, s_ta, tau["ta"] = shrink(e_ta, v_ta * D, p_i[:, None], s_i[:, None], fl("ta"))
    # matchups: residual vs same-tier items for this hero against this enemy, as a shift from usual
    e_v, v_v, n_v = matched(ix, vs["n"][..., None], vs["sr"][..., None], vs["sr2"][..., None], (3,))
    with np.errstate(invalid="ignore", divide="ignore"):
        usual = np.nansum(np.where(n_v > 0, n_v * e_v, 0), 2) / np.maximum(n_v.sum(2), 1)
    d_v, sd_v, _ = shrink(e_v - usual[:, :, None], v_v * DH, 0.0, 0.0, MATCHUP_TAU2)
    return dict(p_i=p_i, s_i=s_i, n_i=n_i, p_hi=p_hi, s_hi=s_hi, n_hi=n_hi, p_w=p_w, s_w=s_w, n_w=n_w,
                p_t=p_t, s_t=s_t, n_t=n_t, p_wa=p_wa, s_wa=s_wa, n_wa=n_wa, p_ta=p_ta, s_ta=s_ta, n_ta=n_ta,
                d_v=d_v, sd_v=sd_v, n_v=n_v, tau=tau)


def item_row(ix, k, n, wins, sp, sr, st, matches, post, sd, neff, wsplit, tsplit, vsrows):
    return {"i": ix.i_ids[k], "n": int(n), "pick": r2(n / max(matches, 1)), "wr": r2(wins / n), "pre": r2(sp / n),
            "a": r2(sr / n), "b": r2(post), "lo": r2(post - 1.96 * sd), "hi": r2(post + 1.96 * sd),
            "v": verdict(post, sd), "neff": int(neff), "mt": round(float(st / n) / 60, 1),
            "wb": wsplit, "tb": tsplit, "vs": vsrows}


def split(p, s, n, min_n=300):
    return [[r2(a), r2(b), int(c)] if c >= min_n and np.isfinite(a) and np.isfinite(b) else None
            for a, b, c in zip(p, s, n)]


def write_view(ix, out, main, vs, hero, D, floors=None):
    E = build_view(ix, main, vs, hero, D, floors)
    out.mkdir(parents=True, exist_ok=True)
    tot = {f: main[f].sum((2, 3)) for f in main}           # [H, I]
    hm, hw = hero["n"], hero["wins"]
    cards = []
    for h in range(-1, ix.H):
        rows = []
        if h < 0:
            n_all = tot["n"].sum(0)
            matches = hm.sum()
        else:
            matches = hm[h]
        if matches < 50:
            continue
        for k in range(ix.I):
            if h < 0:
                n, post, sd, neff = n_all[k], E["p_i"][k], E["s_i"][k], E["n_i"][k]
                agg = lambda f: tot[f][:, k].sum()
                ws, ts, vr = split(E["p_wa"][k], E["s_wa"][k], E["n_wa"][k]), split(E["p_ta"][k], E["s_ta"][k], E["n_ta"][k]), []
            else:
                n, post, sd, neff = tot["n"][h, k], E["p_hi"][h, k], E["s_hi"][h, k], E["n_hi"][h, k]
                agg = lambda f: tot[f][h, k]
                ws, ts = split(E["p_w"][h, k], E["s_w"][h, k], E["n_w"][h, k]), split(E["p_t"][h, k], E["s_t"][h, k], E["n_t"][h, k])
                z = np.where(E["n_v"][h, k] >= 300, np.abs(E["d_v"][h, k]) / E["sd_v"][h, k], 0)
                top = [e for e in np.argsort(-z)[:8] if z[e] >= 2.0]
                vr = [[ix.h_ids[e], r2(E["d_v"][h, k, e]), r2(E["sd_v"][h, k, e]), int(E["n_v"][h, k, e])] for e in top]
            if n < 50 or neff < 50 or not np.isfinite(post) or not np.isfinite(sd):
                continue
            rows.append(item_row(ix, k, n, agg("wins"), agg("sp"), agg("sr"), agg("st"), matches, post, sd, neff, ws, ts, vr))
        rows.sort(key=lambda r: -r["b"])
        hid = 0 if h < 0 else ix.h_ids[h]
        if h >= 0:
            # every enemy's shift for every listed item, in hundredths of a point, for the opponent filter
            q = lambda a, ok: [int(round(float(x) * 1e4)) if o else None for x, o in zip(a, ok)]
            vsm = {}
            for r in rows:
                k = ix.ipos[r["i"]]
                ok = (E["n_v"][h, k] >= 300) & np.isfinite(E["d_v"][h, k]) & np.isfinite(E["sd_v"][h, k])
                if ok.any():
                    vsm[r["i"]] = [q(E["d_v"][h, k], ok), q(E["sd_v"][h, k], ok)]
            (out / f"v{hid}.json").write_text(json.dumps({"hero": hid, "enemies": ix.h_ids, "items": vsm}, separators=(",", ":")))
        wr = None if h < 0 else r2(hw[h] / hm[h])
        (out / f"h{hid}.json").write_text(json.dumps(
            {"hero": hid, "matches": int(matches), "wr": wr, "items": rows}, separators=(",", ":")))
        if h >= 0:
            late = [r for r in rows if ix.items[r["i"]]["tier"] >= 3 and r["pick"] >= 5]
            pop = max(late, key=lambda r: r["n"], default=None)
            best = max(late, key=lambda r: r["b"], default=None)
            cards.append({"id": hid, "matches": int(matches), "wr": wr,
                          "pop": pop and [pop["i"], pop["b"]], "best": best and [best["i"], best["b"]]})
    (out / "heroes.json").write_text(json.dumps(cards, separators=(",", ":")))
    return E["tau"]


def run(end, log=print):
    ix = Index()
    have = sorted(p.name for p in C.CELLS.iterdir() if (p / "main.parquet").exists() and p.name <= end)
    if not have:
        raise SystemExit("no scored days found")
    D = deff()
    if C.SITE.exists():
        shutil.rmtree(C.SITE)
    C.SITE.mkdir(parents=True)
    wins_meta = []
    for W in C.WINDOWS:
        first = (dt.date.fromisoformat(end) - dt.timedelta(days=W - 1)).isoformat()
        days = [d for d in have if d >= first]
        main, vs, hero = load_cells(ix, days)
        for band, bid in [("all", None)] + list(C.BAND_IDS.items()):
            sel = slice(None) if bid is None else [bid]
            tau = write_view(ix, C.SITE / f"w{W}" / band, {f: a[sel].sum(0) for f, a in main.items()},
                             {f: a[sel].sum(0) for f, a in vs.items()}, {f: a[sel].sum(0) for f, a in hero.items()},
                             D, None if bid is None else floors)
            if bid is None:
                floors = tau
        wins_meta.append({"days": W, "from": days[0], "to": days[-1], "n_days": len(days),
                          "matches": int(hero["n"].sum() / 12), "purchases": int(main["n"].sum())})
        log(f"window {W}d: {len(days)} days, {wins_meta[-1]['matches']:,} matches, {wins_meta[-1]['purchases']:,} purchases")
    val = {}
    try:
        val = json.loads((C.DATA / "validation.json").read_text())
    except Exception:
        pass
    meta = {"generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "windows": wins_meta,
            "bands": C.BAND_LABELS, "time_labels": C.TIME_LABELS, "wp_labels": C.WP_LABELS,
            "wp_edges": C.WP_EDGES, "heroes": ix.heroes,
            "items": [ix.items[i] for i in ix.i_ids], "patches": assets.patches(), "validation": val}
    (C.SITE / "meta.json").write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8")
    size = sum(p.stat().st_size for p in C.SITE.rglob("*.json")) / 1e6
    log(f"site data written: {size:.1f} MB")
