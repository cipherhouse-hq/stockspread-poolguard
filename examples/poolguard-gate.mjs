// 10-line Node.js 22+ PoolGuard Pre-Trade Agent Gate (Base x402 v2 · $0.005 USDC)
const SYMBOL = process.argv[2] || "NVDAc";
const SIZE_USD = Number(process.argv[3] || 10000);
const URL = `https://cipherhouse-x402-api.pages.dev/v1/pro/stock-spread?symbol=${SYMBOL}&tradeSizeUsd=${SIZE_USD}&maxSlippageBps=50`;
const headers = process.env.X402_PAYMENT_SIGNATURE ? { "PAYMENT-SIGNATURE": process.env.X402_PAYMENT_SIGNATURE } : {};
const res = await fetch(URL, { headers });
if (res.status === 402) { console.log("HTTP 402 x402 Payment Required:", await res.json()); process.exit(0); }
const { stocks: [s] } = await res.json();
if (!["ALLOW", "SIGNAL_ARB_EDGE"].includes(s.poolGuard.agentAction)) throw new Error(`BLOCKED ${s.symbol}: ${s.poolGuard.agentAction}`);
console.log(`PASS ${s.symbol} | spread=${s.spread.spreadBps}bps | mult=${s.multiplier}x | safeMax=$${s.poolGuard.safeMaxTradeUsd.at50bps}`);
