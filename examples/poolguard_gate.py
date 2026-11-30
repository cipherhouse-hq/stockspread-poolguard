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
