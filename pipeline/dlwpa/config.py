"""Shared constants. Everything tunable lives here."""
import os
from pathlib import Path

ROOT = Path(os.environ.get("DLWPA_ROOT", Path(__file__).resolve().parents[2]))
DATA = Path(os.environ.get("DLWPA_DATA", ROOT / "data"))
RAW = DATA / "raw"          # per-day projected match rows (parquet)
SCORED = DATA / "scored"    # per-day per-purchase scores (parquet, local only)
CELLS = DATA / "cells"      # per-day summary cells (parquet, tiny, persisted)
MODELS = DATA / "models"
SITE = DATA / "site"        # JSON the website reads
ASSETS = DATA / "assets"

API = "https://api.deadlock-api.com"
LAKE_MANIFEST = "https://data.deadlock-api.com/v2/manifest.json"
UA = {"User-Agent": "dlwpa-pipeline/0.1"}

MIN_DURATION_S = 600
N_FOLDS = 2                      # cross-fitting folds, by match_id
TRAIN_ROWS_PER_FOLD = 3_000_000  # purchase events sampled per fold
TIME_EDGES_S = [0, 300, 600, 900, 1200, 1800, 10**6]      # purchase-time buckets
TIME_LABELS = ["0-5", "5-10", "10-15", "15-20", "20-30", "30+"]
WP_EDGES = [0.0, 0.35, 0.45, 0.55, 0.65, 1.0001]          # pre-buy win-probability buckets
WP_LABELS = ["Far behind", "Behind", "Even", "Ahead", "Far ahead"]
# rank bands from average_badge (tier*10 + subtier). 0 = no rank (unranked queue)
BAND_EDGES = [50, 70, 90]        # <50 low, 50-69 mid, 70-89 high, >=90 top
BAND_LABELS = {"all": "All matches", "low": "Initiate-Sentinel", "mid": "Mystic-Ritualist",
               "high": "Emissary-Oracle", "top": "Phantom+"}
BAND_IDS = {"low": 1, "mid": 2, "high": 3, "top": 4}
WINDOWS = [14, 30]               # days
TIERS = {1: 800, 2: 1600, 3: 3200, 4: 6400}
MIN_OTHERS = 30                  # min other-item purchases in a stratum for a matched comparison
DAY_PARTS = int(os.environ.get("DLWPA_DAY_PARTS", "3"))   # each day is processed in this many slices to bound memory
