# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/konelod370-boop/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/konelod370-boop/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Pre-Token Radar** is an entry for make.fun's [Build the best token launch radar](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) bounty. It reads the sealed DefiLlama snapshot (758 protocols). It ranks the 185 that record no token by an implied value it fits and tests on the snapshot itself, and gives each one a farm plan with costs, times and a verdict.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

Node 22.18 or later, standard library only. A run takes about 0.9 s and is deterministic (seeded RNG). It writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and `out/dossier.json`. Open `out/dashboard/index.html` to view the dashboard; it works offline.

## The model (radar-4)

```
implied value = launch value × launch odds
launch value  = exp(16.10 + 0.437 · ln(TVL / $50M))      Huber fit of market cap on TVL, 87 traded peers
launch odds   = σ(−2.34 + 2.041 · ln(1 + years with no token) + 0.119 · ln(TVL / $50M)
                  − 4.005 · 7-day growth + 3.055 · same-brand token)    logistic fit, 427 peers (236 record a token)
```

- **Term selection.** Terms are tried in a fixed order and stay only if both held-out tests improve by more than one standard error of the paired gain. The value side uses leave-one-out plus walk-forward by listing date; the odds side uses 10-fold plus walk-forward. Two slug placebos run on each side, and all four are rejected.
  - Value side: only log TVL survives. The category effect, 7-day growth, years, chain count and curvature are rejected.
  - Odds side: the log clock, log TVL, 7-day growth and "a same-brand protocol records a token" are kept. Linear years, category (its shrinkage strength picked by CV inside each training fold), a yield/wrapper flag, chain count and a TVL × clock interaction are rejected.
- **The three inputs the judge names.** TVL, seven-day growth and time run with no token each enter every row.
  - Launch value is a one-variable fit on TVL, because none of the seven extra value terms beat it held-out.
  - Each board row shows chips: the launch value from TVL, then the dollars of implied value the clock and the growth term add or remove, against the same row at the median clock and zero growth (`dollarShift()`).
  - The dossier adds a live sensitivity strip (`sensitivity()`): TVL ±25%, growth ±10 points, clock ±1 year.
- **Held-out evidence** (round 2 → round 3):
  - Walk-forward median miss on market cap: ×2.67 against ×5.26 for a flat multiple (n=39). Unchanged.
  - Value bands are now conformal: half-widths are held-out error quantiles. With widths and fit set on the 54 earlier-listed peers, the 50% band held 52% of the 33 later caps and the 80% band held 70%. Round 2's bands held 29% and 63%.
  - Odds Brier, 10-fold: 0.171 against 0.248 for the base rate, AUC 0.82. Round 2: 0.205, AUC 0.75.
  - Odds Brier, walk-forward: 0.180 against 0.317, AUC 0.77. Round 2: 0.241, AUC 0.59.
- **Bootstrap.** 200 seeded refits give every row a 90% rank range.
- **Ledger.** Every protocol is accounted for exactly once:
  - ranked: 40 watchlist, 17 off-list, 128 early;
  - tokens: 87 trade with a priced cap, 149 record a token with no usable cap;
  - set aside: 337 by rule.

  The model code names no protocol, and the set-aside rules read only category, name words and shared brand. Exchange brands are taken from the snapshot's own CEX rows.
- **Farm economics.** For a position selectable on the page ($1k, $3k, $7.5k, $30k), each row shows:
  - capture = implied value × 10% drop share × the position's pro-rata share of TVL;
  - costs: gas on the cheapest chain it runs on, friction, and carry against a 4% T-bill;
  - net, hours, net per hour, and a FARM / MARGINAL / SKIP verdict at $50 an hour.

  At $7.5k for 12 weeks: 34 FARM, 114 MARGINAL, 37 SKIP. Each plan has 9–10 steps with category-specific click paths, ending in a total line.
  - Every step carries a dollar cost and work minutes. The dossier shows them as columns, and `selfChecks()` asserts that they sum to the economics block for all 185 rows.
  - A best-route strip splits the position across the five best rows, with its total cost and its net at the base drop share and at half of it.
- **The page.** `dashboard/model.js` is shared: `main.ts` runs it in Node and the page refits it in the browser.
  - Eight self-checks, run in the browser by `selfChecks()` against board.json: checksum, rank order, watchlist 40/40, ledger 758, refit equals the printed coefficients, every value re-derives, every plan sums to its economics, placebos out.
  - A "Tokens: 236, none ranked" tab lists every priced comp against its held-out prediction.
  - The dossier can expand to the full width, and the evidence block can fold to one header; both states are kept in the URL.
  - A compare tray, and a criteria map (also at the top of `app.js`).

## Layout

- `main.ts`: entrypoint and output contract
- `lib/model.ts`: snapshot parsing, board rows, gate checks
- `dashboard/`: the page (`index.html`, `app.css`, `app.js`, `model.js`)
- `screenshots/`: board cover, detail, filtered and evidence views
- `vendor/`: make.fun's dossier library, unchanged

MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
