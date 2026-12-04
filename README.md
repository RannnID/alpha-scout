# alpha-scout

**An autonomous agent that scouts newly launched tokens across BSC, Base and
Solana — and scores them before they trend.**

Most token scanners show you what already pumped. alpha-scout watches the
feeds where tokens appear *first* — DexScreener token profiles and boosts —
enriches every fresh token with live pair data, and scores it with a
transparent model built from hard lessons:

- **Liquidity below $30k is a hard gate.** If you can't exit, it's not an opportunity.
- **Volume ≫ market cap is a wash-trading smell** — and is penalized, not celebrated.
- **+2,000% in an hour is not "early".** The model pays for freshness, not FOMO.
- **Every score explains itself.** Each alert lists the exact reasons behind the number.

No API keys. No dependencies. Just Node.js 18+.

## Quickstart

```bash
git clone https://github.com/RannnID/alpha-scout.git
cd alpha-scout
node index.js --once     # one discovery pass
node index.js            # keep watching (every 5 minutes by default)
```

## Sample output

```
[NEW] Example Token ($EXT) — score 78/100 HOT
chain: bsc  contract: 0x0000...0000
price: $0.000421  mcap: $421.0k  liq: $132.5k
1h: +64.0%  24h: +310.2%  vol24h: $512.3k
  - born 22m ago — early (+18)
  - solid liquidity $132.5k (+15)
  - healthy volume/mcap ratio 1.2x (+12)
  - strong live momentum +64% in 1h (+15)
  - has a DexScreener token profile — project put up links/info (+8)
  - boosted on DexScreener — team is spending on visibility (+7)
  - social links present (+5)
chart: https://dexscreener.com/bsc/0x...
Detection only — not financial advice. Always audit the contract yourself.
```

## How it works

```
DexScreener profiles ─┐
                      ├─> merge + dedupe ─> enrich (live pair data) ─> score ─> alert?
DexScreener boosts ───┘                                                    │
                                          state.json remembers alerts ────┘
                                          (re-alerts only on a 5x move)
```

1. **Discover** — merges the latest token-profile and token-boost feeds for
   BSC, Base and Solana, deduped by `chain:address`.
2. **Enrich** — fetches live pair data (price, market cap, liquidity,
   volume, momentum, pair age) for each token.
3. **Score** — applies the gates and the scoring model in `score.js`.
   Every point is explained in plain language.
4. **Alert** — prints to the terminal (and to Telegram, if configured)
   once per token; a second alert fires only if the token later moves
   **5x** from the first alert's market cap.

## Configuration

All via environment variables:

| Variable | Default | Meaning |
|---|---|---|
| `CHAINS` | `bsc,base,solana` | chains to watch |
| `MIN_SCORE` | `45` | minimum score to alert |
| `POLL_SECONDS` | `300` | delay between passes in loop mode |
| `STATE_FILE` | `./state.json` | dedupe store location |
| `TELEGRAM_BOT_TOKEN` | — | optional: send alerts to Telegram |
| `TELEGRAM_CHAT_ID` | — | optional: send alerts to Telegram |

## Scoring model (summary)

| Signal | Points |
|---|---|
| Born <15m ago | +25 |
| Born <1h ago | +18 |
| Liquidity ≥ $250k | +20 |
| Liquidity ≥ $100k | +15 |
| Volume/mcap 1x–5x | +12 |
| Volume/mcap > 5x | **−15** (wash smell) |
| 1h momentum +30%…+500% | +15 |
| 1h momentum > +500% | **−10** (already mooned) |
| Has token profile | +8 |
| Boosted | +7 |
| Social links | +5 |

Verdicts: **HOT** ≥ 70 · **INTERESTING** ≥ 45 · **WATCH** ≥ 25 · **PASS** below.

Hard gates (score forced to SKIP): liquidity < $30k, market cap > $5M.

The full model lives in [`score.js`](score.js) and is covered by unit tests.

## Tests

```bash
npm test   # node --test, no dev dependencies
```

## Roadmap

- GeckoTerminal new-pool feed as a third discovery source
- Holder-concentration check (top-10 wallet share) as a risk signal
- Optional webhook sink (Discord / generic POST)
- Backtest mode against historical launches

## Disclaimer

alpha-scout is a **detection and information tool**. It does not trade, does
not recommend buying anything, and cannot audit contracts for you. Most newly
launched tokens go to zero. Always verify the contract, the team and the
liquidity yourself before making any decision.

## License

MIT © Septian Aldera Ansa
