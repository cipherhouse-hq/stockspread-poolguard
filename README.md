# CipherHouse StockSpread & PoolGuard (Base B20 / ERC-8056)

Pre-trade slippage gate and 24/7 Base DEX vs Coinbase Chainlink NAV spread radar for tokenized stocks — [Open live radar](https://cipherhouse-stocks.pages.dev/).

By [CipherHouse](https://cipherhouse-hq.github.io/) · **x402 Settlement Proof:** [`0x9bf9...5737` on BaseScan](https://basescan.org/address/0x9bf9be52795B16B15984Cb031bA26A8718a05737) · **Apify MCP:** [Hyperliquid & StockSpread](https://apify.com/cipherhouse/hyperliquid-funding-and-stock-spread) · **License:** MIT

![StockSpread and PoolGuard radar overview](.github/screenshots/radar-overview.png)

![Live Base B20 tokenized stock matrix](.github/screenshots/b20-stock-matrix.png)

---

## 10-Line x402 Agent Gate (Ready to Run)

Protect any autonomous Base trading or rebalancing agent from after-hours depegs, 8x ERC-8056 multiplier mispricing, and thin-pool slippage traps with 1 HTTP 402 call (`$0.005` Base Mainnet USDC via PayAI Bazaar):

### Node.js (20+) — `examples/poolguard-gate.mjs`

```js
// 10-line Node.js PoolGuard Pre-Trade Agent Gate (Base x402 v2 · $0.005 USDC)
const SYMBOL = process.argv[2] || "NVDAc";
const SIZE_USD = Number(process.argv[3] || 10000);
const URL = `https://cipherhouse-x402-api.pages.dev/v1/pro/stock-spread?symbol=${SYMBOL}&tradeSizeUsd=${SIZE_USD}&maxSlippageBps=50`;
const headers = process.env.X402_PAYMENT_SIGNATURE ? { "PAYMENT-SIGNATURE": process.env.X402_PAYMENT_SIGNATURE } : {};
const res = await fetch(URL, { headers });
if (res.status === 402) { console.log("HTTP 402 x402 Payment Required:", await res.json()); process.exit(0); }
const { stocks: [s] } = await res.json();
if (!["ALLOW", "SIGNAL_ARB_EDGE"].includes(s.poolGuard.agentAction)) throw new Error(`BLOCKED ${s.symbol}: ${s.poolGuard.agentAction}`);
console.log(`PASS ${s.symbol} | spread=${s.spread.spreadBps}bps | mult=${s.multiplier}x | safeMax=$${s.poolGuard.safeMaxTradeUsd.at50bps}`);
```

### Python (3.10+) — `examples/poolguard_gate.py`

```python
# 10-line Python PoolGuard Pre-Trade Agent Gate (Base x402 v2 · $0.005 USDC)
import os, sys, requests
symbol = sys.argv[1] if len(sys.argv) > 1 else "NVDAc"
size_usd = int(sys.argv[2]) if len(sys.argv) > 2 else 10000
url = f"https://cipherhouse-x402-api.pages.dev/v1/pro/stock-spread?symbol={symbol}&tradeSizeUsd={size_usd}&maxSlippageBps=50"
headers = {"PAYMENT-SIGNATURE": os.environ["X402_PAYMENT_SIGNATURE"]} if "X402_PAYMENT_SIGNATURE" in os.environ else {}
r = requests.get(url, headers=headers, timeout=10)
if r.status_code == 402: raise SystemExit(f"HTTP 402 x402 Payment Required: {r.json()}")
s = r.json()["stocks"][0]
assert s["poolGuard"]["agentAction"] in ("ALLOW", "SIGNAL_ARB_EDGE"), f"BLOCKED {s['symbol']}: {s['poolGuard']['agentAction']}"
print(f"PASS {s['symbol']} | spread={s['spread']['spreadBps']}bps | mult={s['multiplier']}x | safeMax=${s['poolGuard']['safeMaxTradeUsd']['at50bps']}")
```

---

## Features

- **ERC-8056 Multiplier Parity:** Automatically divides Base B20 DEX prices by live corporate-action multipliers (e.g., `8x SNDKc`, dividend-adjusted `NVDAc`/`AAPLc`) so agents never misprice tokens.
- **Constant-Product PoolGuard Ceiling:** Computes exact safe max-trade USD caps at `25 bps`, `50 bps`, and `100 bps` slippage limits plus recommended split-order chunk counts.
- **1-Click Non-Custodial Base DEX Deep-Links:** Generates pre-filled Aerodrome & Uniswap Base swap URLs using Base USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`), the B20 contract address, and the PoolGuard safe USDC amount.
- **x402 v2 Base Mainnet USDC Settlement:** Verified settlement wallet [`0x9bf9be52795B16B15984Cb031bA26A8718a05737`](https://basescan.org/address/0x9bf9be52795B16B15984Cb031bA26A8718a05737).

---

## Local Usage & Tests

```bash
npm test
node examples/poolguard-gate.mjs NVDAc 10000
```

## Disclaimer

CipherHouse StockSpread & PoolGuard is a 100% non-custodial, read-only market analytics and slippage estimation library provided for informational and educational purposes only. It does **not** execute trades, custody funds, route orders, or offer securities.
