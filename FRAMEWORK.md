# Coachless for Deadlock: build framework

Researched 24 Dec 2026. Working title is the folder name; the product needs its own name (see "What only you can do").

## 1. What the research changes

The original idea was "Coachless, but for Deadlock": Win Probability Added (WPA) for items. Coachless (coachless.gg) computes WPA as *buyers' win rate minus their average win probability just before buying*, so an item gets no credit for being bought by teams already winning.

That idea alone is no longer open ground in Deadlock:

| Who | What they ship | Their weakness |
|---|---|---|
| Statlocker / Buildlocker | "Item Meta Model" WPA, comeback vs win-more views, desktop app, about 5M visits a month | Top ranks only, 3-minute resolution, compares against "no purchase", method partly withheld |
| deadlock-api.com | WPA column comparing each item with same-tier alternatives in the same situation, with ranges and a verdict label | No methodology write-up, no matchup filter, mostly "Unclear" verdicts, a data site and not a coaching product |
| Deadlock Labs, SeeMeta, MetaBot, Deadlock Academy | Lighter adjusted metrics ("expected for its buyers", "vs tier") | No game-state model |

So the product must win on what nobody does yet:

1. **Buy-now advisor.** "I'm this hero, with this many souls, ahead or behind, against these enemies: which affordable item adds the most?" Every existing WPA is a per-item average.
2. **Personal item review.** Paste a match or Steam profile and see what each of your purchases was worth, and what the better buy was. Coachless charges for its equivalent; no Deadlock site has one.
3. **Matchup-aware WPA.** Item value against specific enemy heroes and enemy damage profiles.
4. **A method people can check.** Public methodology, calibration charts, placebo tests, and patch backtests. Uncertainty shown on every number.
5. **All ranks.** Shrinkage statistics make low-sample ranks usable instead of hidden.

## 2. Product scope

### MVP (the Coachless core, done right)
- **Hero build page**: recommended path by slot order, "most built" beside "highest WPA", each item with WPA, range, and purchase count.
- **Items table**: WPA, range, verdict, buys, pick rate, pre-buy win probability, win rate. Filters: hero, rank band, patch, purchase time.
- **Item detail**: WPA by ahead / even / behind, by purchase time, by hero, by enemy hero.
- **Methodology page**: the definition, the validation charts, the caveats.

### Differentiators (after MVP)
- Buy-now advisor (web form first; overlay much later, if ever).
- Personal match review by match ID or Steam ID, no login.
- Patch-change tracker: which items moved after each balance patch.

### Explicitly out of scope for now
Desktop overlay, accounts and login, premium tier, Street Brawl mode, ability-order WPA, replay parsing.

## 3. Data

Everything comes from the community deadlock-api.com, free and without scraping or Steam bot accounts.

- **Source**: bulk match metadata endpoint (up to 10,000 matches per call, NDJSON) for daily pulls; the hourly data lake (about 60M matches, 922 GB) for one-off backfill.
- **Fields used**: per-purchase `game_time_s`, `item_id`, `sold_time_s`, `flags`; net-worth snapshots; deaths; objectives; mid boss; hero; team; winner; `average_badge`; mode.
- **Volume**: about 205-230k Normal-mode matches a day, of which about 40k are ranked. A two-week patch window is roughly 3M matches.
- **Assets**: hero and item names, tiers, costs and icons from `/v1/assets/*`.
- **Patch tagging**: no patch column exists; derive it from match start time and `/v2/patches`.

Cleaning rules that matter:
- Keep Normal mode only. Drop Street Brawl, private lobbies, bot games, `not_scored`, and matches with abandons.
- `flags = 1` on an item means it was consumed into an upgrade, not sold.
- Ability point entries share the items array; separate them by joining to the assets list.
- Only ranked matches carry a rank. Rank filters use ranked matches; the "all ranks" view uses everything.

Known limits:
- Net-worth snapshots are every 3 minutes to 15:00, then every 5. The exact state at purchase must be reconstructed (section 4).
- Valve has no official API and has throttled trackers before (September 2024). The whole ecosystem depends on deadlock-api.
- deadlock-api publishes no data licence or commercial terms. Other ad-funded sites run on it, but written confirmation is worth getting.

## 4. Method

### Step 1: win-probability model
- **Model**: LightGBM, calibrated, predicting the buyer's team winning from the game state.
- **Features**: game time, team net-worth lead, per-player net worth and level, objectives and mid-boss state, players dead, both drafts (hero identities), average rank. The buyer's items are excluded on purpose.
- **Training**: one sampled state per 5-minute window per match to limit autocorrelation; time-split train / calibrate / test; retrained per major patch.
- **Bar to pass**: beat "richer team wins" at every minute, calibration error under 1%. Published benchmarks suggest about 62% accuracy at 5 minutes and 82% at 30.

### Step 2: pre-buy state reconstruction
Snapshots can be up to 5 minutes stale, and buying a 6,400-soul item reveals the player is richer than the last snapshot says. Without correction, expensive items get a false positive bump. Fix: interpolate net worth between snapshots and adjust with cumulative spend, kills and objectives since the last snapshot.

### Step 3: the estimators
| | Definition | Role |
|---|---|---|
| **A. Residual WPA** | mean(won − pre-buy win probability) per item, hero, filter | Baseline; matches Coachless; ships first |
| **B. Matched WPA** | A's residual compared with other purchases in the same hero × cost tier × time bucket × win-probability decile | The headline number; answers "this item or another at the same souls?" |
| **C. Doubly-robust check** | Propensity model for item choice plus outcome model | Internal audit on the top 50 items; not shown in the UI |

All three measure an item *relative to what players usually buy in that situation*. An item everyone buys scores near zero by construction. The UI must say this.

### Step 4: honest numbers
- Hierarchical shrinkage: item → item × hero → item × hero × rank.
- Intervals clustered by match, since six teammates share one outcome.
- A verdict label (helps / unclear / hurts) with false-discovery control.
- For scale: a ±1 point interval needs about 9,000 purchases; ±0.5 needs about 35,000.

### Step 5: validation, published on the site
- Calibration curves and log loss by minute and by rank.
- Placebo: shuffled item labels within a cell must give WPA near zero.
- Negative control: mean residual by cost tier, ignoring item identity, must be near zero (this catches the stale-snapshot leak).
- Patch backtest: when Valve buffs or nerfs an item, its WPA should move the right way while untouched items stay flat.
- Split-half stability across random halves of matches.

## 5. Architecture, designed for near-zero upkeep

No always-on server and no database to manage.

```
GitHub Actions (daily cron)
  1. pull yesterday's matches from deadlock-api
  2. clean, rebuild pre-buy states           (DuckDB + Python)
  3. score every purchase with current model (LightGBM)
  4. write per-day summary counts per cell   (small Parquet files)
  5. roll up windows, shrink, build JSON     (one file per hero / item / filter)
  6. upload JSON to blob storage, trigger site revalidation
GitHub Actions (on new patch, auto-detected)
  retrain + recalibrate model, rerun validation, publish report
Next.js site on Vercel
  reads precomputed JSON; no queries at request time
```

Why this shape:
- **Only summary counts are stored**, not raw matches or account IDs. Storage stays tiny, and player deletion requests upstream need no action here.
- **Scoring is naturally out-of-sample**: the model is trained on earlier matches than the ones it scores.
- **Failures are safe**: if a daily run fails, the site keeps serving yesterday's data and the job alerts by email.
- **Cost**: expected under $20 a month until traffic justifies more.

Stack: Python (DuckDB, LightGBM, Polars) for the pipeline; Next.js App Router on Vercel for the site; Vercel Blob for the JSON; GitHub for code and scheduled jobs.

Unproven assumptions, tested in Phase 0:
- A free GitHub runner can score a day of purchases (roughly 50M) inside its time limit. Fallback: a small rented server or sampling unranked matches.
- The bulk endpoint's rate budget covers a daily pull without an API key.
- State reconstruction is accurate enough to pass the negative control.

## 6. Phases

| Phase | Outcome | Gate to move on |
|---|---|---|
| **0. Spike** | Pull one week of matches, train a first model, compute estimator A for one hero | Model beats the net-worth baseline; our WPA correlates with deadlock-api's own endpoint |
| **1. Pipeline** | Automated daily job, patch detection, summary storage | Seven unattended daily runs in a row |
| **2. Method** | Estimators A and B, shrinkage, intervals, full validation suite | Placebo and negative control pass |
| **3. Site MVP** | Hero builds, items table, item detail, methodology page | Live on a domain |
| **4. Differentiators** | Buy-now advisor, personal match review, matchup WPA | Shipped one at a time |
| **5. Growth and money** | SEO pages per hero and item, creator outreach, ads; premium only if usage supports it | — |

## 7. Risks

| Risk | Mitigation |
|---|---|
| Valve throttles data again | Stored summaries keep the site working; nothing else can be done |
| deadlock-api changes terms or goes down | Ask for written OK and a key early; consider sponsoring them |
| Statlocker closes the gap | Lead with the advisor and personal review, not the WPA table |
| Effects are small and mostly "unclear" | Shrinkage, wide default windows, and honest labels; the advisor ranks options even when differences are small |
| Frequent balance patches | Per-patch windows with recency weighting; auto retrain |
| Trademark | "Not affiliated with Valve" disclaimer; avoid "Deadlock" as the brand name itself |

## 8. What only you can do

Everything else can be built and automated without you.

1. **Pick a name and buy a domain.** The one creative decision.
2. **Create an empty GitHub repo and connect it to Vercel.** About five minutes.
3. **Post one message in the deadlock-api Discord** asking for an API key and confirming an ad-supported site is fine. Not needed until Phase 3.

## Sources

- Coachless: https://coachless.gg/wpa and the founder's thesis, https://sal.aalto.fi/publications/pdf-files/theses/mas/tjal24a_public.pdf
- Deadlock data: https://api.deadlock-api.com/docs, https://deadlock-api.com/data-dumps, https://github.com/deadlock-api/deadlock-api
- Existing Deadlock WPA: https://deadlock-api.com/analytics/items, https://buildlocker.gg/items/meta-model, https://buildlocker.gg/docs/WPA_METHODOLOGY_PAPER_PUBLIC.pdf
- Open-source replications: https://github.com/t0maaash/deadlock-items-wpa, https://github.com/Celian-mrc/deadlock-wpa
- Win-probability practice: https://arxiv.org/abs/2006.15521, https://opensourcefootball.netlify.app/posts/2020-09-28-nflfastr-ep-wp-and-cp-models/
- Game state: https://deadlock.wiki/Items, https://deadlock.wiki/Updates

Not verified: Reddit sentiment (unreachable during research), Coachless's launch date, deadlock-api's key-request process and commercial stance.
