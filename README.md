# Soulwise

Item win probability added (WPA) for Deadlock. Working name; change it in `web/lib/site.ts`.

- `FRAMEWORK.md`: research and the plan this was built from.
- `pipeline/`: Python. Pulls matches from the deadlock-api.com data lake, trains a win-probability model, scores every shop purchase, and writes small JSON files.
- `web/`: Next.js site that reads those JSON files. No database, no server code.
- `.github/workflows/daily.yml`: runs the pipeline every day and publishes.

## Run locally

```bash
python -m venv .venv && .venv/Scripts/pip install -r pipeline/requirements.txt   # Windows; use bin/ on macOS/Linux
cd pipeline
../.venv/Scripts/python -m dlwpa.cli backfill --days 14 --train-days 7   # extract, train, score, aggregate
../.venv/Scripts/python -m dlwpa.cli validate                            # writes data/validation.json
../.venv/Scripts/python -m dlwpa.cli aggregate                           # rebuild data/site
cd ../web && npm install && npm run dev                                  # copies data/site into public/data
```

## Go live

1. Push this repo to GitHub as a **public** repository (the free runner size the pipeline needs, and the site build downloads the `data` branch without a token).
2. Import the repo in Vercel with root directory `web`.
3. Run the "Daily data refresh" workflow once from the Actions tab. It then runs every day at 09:30 UTC.

## How the numbers are made

See `/method` on the site, or `pipeline/dlwpa/aggregate.py` (matched WPA and shrinkage) and
`pipeline/dlwpa/features.py` (pre-purchase game state).
