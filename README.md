# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/konelod370-boop/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/konelod370-boop/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

**Pre-Token Radar** is an entry for make.fun's [Build the best token launch radar](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) bounty. It reads the sealed DefiLlama snapshot, ranks the protocols that record no token by an implied value, and gives each one a farm plan. The plan lists each step's cost and time.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
```

Node 22.18 or later, standard library only. The run writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/` and `out/dossier.json`. Open `out/dashboard/index.html` to view the dashboard; it works offline.

## The model (radar-2)

```
implied value = TVL × family multiple × growth × durability × breadth
```

- **Family multiple**: the median market cap ÷ TVL of the snapshot's own traded tokens in the same value family (credit, trading, asset-mgmt, yield, rwa, infra). The median is shrunk toward the whole market's by n ÷ (n + 5). The 25th and 75th percentiles give each row a bear and a bull value.
- **Growth**: (1 + 7-day TVL change)^0.5, with the change clamped to −50%…+100%.
- **Durability**: 0.5 + 0.5 × (1 − e^(−days/365)), where days counts from when DefiLlama began tracking the protocol with no token.
- **Breadth**: +3% for each chain after the first, up to +15%.

The model never names a protocol. Protocols whose token trades, or that carry the ticker of a traded token, are set aside, and the page lists each one with its reason. So are wrapped, staked or bridged products, versioned releases, exchange products and siblings of token-bearing protocols. Every watchlist slug is ranked. Below the $50M floor, every remaining pre-token protocol is ranked too.

The model lives in `dashboard/model.js`. `main.ts` runs it in Node to write `board.json`. The page runs the same file on the snapshot and checks every rank and value against `board.json`.

## Layout

- `main.ts`: entrypoint and output contract
- `lib/model.ts`: snapshot parsing, board rows, gate checks
- `dashboard/`: the page (`index.html`, `app.css`, `app.js`, `model.js`)
- `screenshots/`: board, detail, filtered and model views
- `vendor/`: make.fun's dossier library, unchanged

MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
