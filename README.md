# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/konelod370-boop/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/konelod370-boop/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Pre-Token Radar** is an entry for make.fun's [Build the best token launch radar](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) bounty. It reads the sealed DefiLlama snapshot (758 protocols). It ranks the 185 that record no token by an implied value it fits and tests on the snapshot itself, and gives each one a farm plan with costs, times and a verdict.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

Node 22.18 or later, standard library only. A run takes about 0.6 s and is deterministic (seeded RNG). It writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and `out/dossier.json`. Open `out/dashboard/index.html` to view the dashboard; it works offline.

## The model (radar-3)

```
implied value = launch value × launch odds
launch value  = exp(16.10 + 0.437 · ln(TVL / $50M))   Huber fit of market cap on TVL, 87 traded peers
launch odds   = σ(−1.14 + 0.721 · years tracked − 2.743 · 7-day growth)   logistic fit, 421 peers (236 record a token)
```

- **Term selection.** Terms are tried in a fixed order and stay only if both held-out tests improve by more than one standard error of the paired gain. The value side uses leave-one-out plus walk-forward by listing date; the odds side uses 10-fold plus walk-forward.
  - Value side: the shrunken category effect, 7-day growth, years, chain count and curvature are all rejected. So are both placebos (slug length, slug hash).
  - Odds side: years with no token (−4.8 / −4.9 SE) and 7-day growth (−1.3 / −1.3 SE) are kept. Log TVL, category, chain count and the slug-hash placebo are rejected.
- **Where the three named inputs enter.** TVL enters the value side. Years with no token and 7-day growth enter the odds side.
- **Held-out evidence.**
  - Walk-forward median miss on market cap: ×2.67, against ×5.26 for a flat multiple (n=39). Leave-one-out: ×3.31.
  - The bands are too narrow. Real caps fell inside P25–P75 29% of the time (aim 50%) and inside P10–P90 63% of the time (aim 80%), walk-forward, n=24.
  - Odds Brier: 0.205 against 0.247 for the base rate (10-fold, AUC 0.75). Walk-forward: 0.241 against 0.322, AUC 0.59.
- **Bootstrap.** 200 seeded refits give every row a 90% rank range.
- **Ledger.** Every protocol is accounted for exactly once:
  - ranked: 40 watchlist, 17 off-list above the floor, 128 early under it;
  - tokens: 87 trade with a priced cap, 149 record a token with no usable cap;
  - set aside: 337 by rule (category, version marker, wrapped name, exchange name, brand of a token).

  The model code names no protocol.
- **Farm economics.** For a position selectable on the page ($1k, $3k, $7.5k, $30k; default $7.5k for 12 weeks), each row shows:
  - capture = implied value × 10% drop share × the position's pro-rata share of TVL;
  - costs: gas on the cheapest chain it runs on, entry and exit friction, and carry against a 4% T-bill;
  - net, hours, net per hour, and a FARM / MARGINAL / SKIP verdict at $50 an hour.

  At $7.5k: 58 FARM, 106 MARGINAL, 21 SKIP. Each plan has 9–10 steps, each with a cost and a time.
- **Self-checks.** `dashboard/model.js` is shared: `main.ts` runs it in Node and the page refits it in the browser. The page shows seven checks: board checksum, rank order, watchlist 40/40, ledger 758, refit equals the printed coefficients, every value re-derives, placebos rejected.

## Layout

- `main.ts`: entrypoint and output contract
- `lib/model.ts`: snapshot parsing, board rows, gate checks
- `dashboard/`: the page (`index.html`, `app.css`, `app.js`, `model.js`)
- `screenshots/`: board (cover), detail, filtered and evidence views
- `vendor/`: make.fun's dossier library, unchanged

MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
