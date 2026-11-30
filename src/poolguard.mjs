// CipherHouse StockSpread & PoolGuard — Pure ESM Core Library (Zero Dependencies)
// Non-custodial market analytics, ERC-8056 multiplier guard & Base DEX safe-size router.

export const COINBASE_TOKENIZED_STOCKS_URL =
  "https://api.coinbase.com/v1/tokenized-stocks?include_zero_supply=false&page_size=200";
export const BASE_USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const X402_PRO_ENDPOINT = "https://cipherhouse-x402-api.pages.dev/v1/pro/stock-spread";
export const X402_FREE_ENDPOINT = "https://cipherhouse-x402-api.pages.dev/v1/free/stock-spread";
export const X402_SETTLEMENT_WALLET = "0x9bf9be52795B16B15984Cb031bA26A8718a05737";

const PRE_IPO_SYMBOLS = new Set(["SPCXc", "ANTc"]);

const toNum = (val, fallback = 0) => {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
};

const round = (val, decimals = 4) => {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
};

export function estimatePoolSlippagePct(tradeSizeUsd, poolLiquidityUsd) {
  const trade = toNum(tradeSizeUsd, 0);
  const liq = toNum(poolLiquidityUsd, 0);
  if (trade <= 0) return 0;
  if (liq <= 0) return 99.99;
  const quoteReserve = liq / 2;
  return round(Math.min(99.99, (trade / (quoteReserve + trade)) * 100), 4);
}

export function calcSafeMaxTradeUsd(poolLiquidityUsd, maxSlippagePct) {
  const liq = toNum(poolLiquidityUsd, 0);
  const p = toNum(maxSlippagePct, 0) / 100;
  if (liq <= 0 || p <= 0 || p >= 1) return 0;
  const quoteReserve = liq / 2;
  return Math.round(quoteReserve * (p / (1 - p)));
}

export function buildBaseDexSwapLinks({ contractAddress, tradeSizeUsd = 10000, safeMaxUsd = 0, isPaused = false, poolCount = 1 } = {}) {
  const safeUsdcAmount = safeMaxUsd > 0 ? Math.max(1, Math.min(Math.round(tradeSizeUsd), Math.round(safeMaxUsd))) : 0;
  const canRoute = Boolean(contractAddress) && safeUsdcAmount > 0 && !isPaused && poolCount > 0;
  return {
    canRoute,
    safeUsdcAmount,
    inputToken: BASE_USDC_ADDRESS,
    outputToken: contractAddress || null,
    aerodromeUrl: canRoute
      ? `https://aerodrome.finance/swap?from=${BASE_USDC_ADDRESS}&to=${encodeURIComponent(contractAddress)}&amount=${safeUsdcAmount}`
      : null,
    uniswapUrl: canRoute
      ? `https://app.uniswap.org/swap?chain=base&inputCurrency=${BASE_USDC_ADDRESS}&outputCurrency=${encodeURIComponent(contractAddress)}&exactAmount=${safeUsdcAmount}&exactField=input`
      : null,
    disclaimer:
      "Non-custodial external DEX links only. CipherHouse does not execute trades, custody funds, or route orders."
  };
}

export function evaluateStockSpreadAndPoolGuard(
  token,
  rawPairs,
  { tradeSizeUsd = 10000, maxSlippageBps = 50 } = {}
) {
  const size = Math.max(100, Math.min(5_000_000, toNum(tradeSizeUsd, 10000)));
  const maxSlipPct = Math.max(0.05, Math.min(10, toNum(maxSlippageBps, 50) / 100));
  const multiplier = toNum(token.multiplier, 1) > 0 ? toNum(token.multiplier, 1) : 1;
  const navPriceUsd = toNum(token.nav_price, 0) > 0 ? round(toNum(token.nav_price, 0), 4) : null;
  const pausedFeatures = Array.isArray(token.paused_features) ? token.paused_features : [];
  const baseAddr = String(token.contract_address || "").toLowerCase();

  const pools = (Array.isArray(rawPairs) ? rawPairs : [])
    .filter((p) => p && p.chainId === "base" && String(p.baseToken?.address || "").toLowerCase() === baseAddr)
    .map((p) => ({
      dexId: p.dexId || "unknown",
      pairAddress: p.pairAddress || null,
      priceUsd: p.priceUsd != null ? round(toNum(p.priceUsd, NaN), 4) : null,
      liquidityUsd: Math.round(toNum(p.liquidity?.usd, 0)),
      volume24hUsd: Math.round(toNum(p.volume?.h24, 0)),
      url: p.url || null
    }))
    .filter((p) => Number.isFinite(p.priceUsd) && p.priceUsd > 0)
    .sort((a, b) => b.liquidityUsd - a.liquidityUsd);

  const primaryPool = pools[0] || null;
  const primaryLiq = primaryPool?.liquidityUsd ?? 0;
  const dexPriceUsd = primaryPool?.priceUsd ?? null;
  const spreadPct = dexPriceUsd !== null && navPriceUsd ? round(((dexPriceUsd - navPriceUsd) / navPriceUsd) * 100, 3) : null;
  const spreadBps = spreadPct !== null ? round(spreadPct * 100, 1) : null;
  const estSlippagePct = primaryPool ? estimatePoolSlippagePct(size, primaryLiq) : null;
  const estSlippageBps = estSlippagePct !== null ? round(estSlippagePct * 100, 1) : null;
  const safeMaxTradeUsd = {
    at25bps: calcSafeMaxTradeUsd(primaryLiq, 0.25),
    at50bps: calcSafeMaxTradeUsd(primaryLiq, 0.5),
    at100bps: calcSafeMaxTradeUsd(primaryLiq, 1.0),
    atUserLimit: calcSafeMaxTradeUsd(primaryLiq, maxSlipPct)
  };
  const netArbEdgeBps =
    spreadBps !== null && estSlippageBps !== null ? round(Math.max(0, Math.abs(spreadBps) - estSlippageBps - 5), 1) : 0;

  let verdict = "SAFE_EXECUTION";
  let agentAction = "ALLOW";
  if (pausedFeatures.length > 0) {
    verdict = "PAUSED";
    agentAction = "ABORT_PAUSED";
  } else if (!primaryPool || primaryLiq < 5000) {
    verdict = "NO_DEX_LIQUIDITY";
    agentAction = "ABORT_NO_LIQUIDITY";
  } else if (estSlippagePct >= 2.0 || primaryLiq < 50000) {
    verdict = "SLIPPAGE_TRAP";
    agentAction = "ABORT_SLIPPAGE_TRAP";
  } else if (estSlippagePct > maxSlipPct) {
    verdict = "CAUTION_SPLIT_ORDER";
    agentAction = "SPLIT_ORDER";
  } else if (netArbEdgeBps >= 15) {
    verdict = "ARB_OPPORTUNITY";
    agentAction = "SIGNAL_ARB_EDGE";
  }

  return {
    symbol: token.symbol,
    name: token.name || token.symbol,
    category: PRE_IPO_SYMBOLS.has(token.symbol) ? "PRE_IPO_PRIVATE" : "PUBLIC_EQUITY",
    contractAddress: token.contract_address,
    multiplier: round(multiplier, 8),
    isMultiplierNonOne: Math.abs(multiplier - 1) > 1e-6,
    navPriceUsd,
    dexPriceUsd,
    effectiveUnderlyingShareUsd: dexPriceUsd !== null ? round(dexPriceUsd / multiplier, 4) : null,
    spreadPct,
    spreadBps,
    netArbEdgeBps,
    poolGuard: {
      evaluatedTradeSizeUsd: size,
      maxSlippageBps: Math.round(maxSlipPct * 100),
      estSlippagePct,
      estSlippageBps,
      safeMaxTradeUsd,
      verdict,
      agentAction,
      recommendedChunks:
        safeMaxTradeUsd.atUserLimit > 0 && size > safeMaxTradeUsd.atUserLimit
          ? Math.ceil(size / safeMaxTradeUsd.atUserLimit)
          : 1
    },
    swapRoutes: buildBaseDexSwapLinks({
      contractAddress: token.contract_address,
      tradeSizeUsd: size,
      safeMaxUsd: safeMaxTradeUsd.atUserLimit,
      isPaused: pausedFeatures.length > 0,
      poolCount: pools.length
    })
  };
}

export async function fetchBaseStockSpreadReport({
  symbol = "NVDAc",
  tradeSizeUsd = 10000,
  maxSlippageBps = 50,
  fetchFn = fetch
} = {}) {
  const cbRes = await fetchFn(COINBASE_TOKENIZED_STOCKS_URL, { headers: { Accept: "application/json" } });
  if (!cbRes.ok) throw new Error(`Coinbase B20 API HTTP ${cbRes.status}`);
  const cbJson = await cbRes.json();
  const target = (cbJson.tokens || []).find(
    (t) => String(t.symbol || "").toLowerCase() === String(symbol).toLowerCase()
  );
  if (!target) throw new Error(`Base B20 symbol '${symbol}' not found`);
  const dexRes = await fetchFn(`https://api.dexscreener.com/tokens/v1/base/${target.contract_address}`);
  if (!dexRes.ok) throw new Error(`DexScreener Base HTTP ${dexRes.status}`);
  const pairs = await dexRes.json();
  return evaluateStockSpreadAndPoolGuard(target, Array.isArray(pairs) ? pairs : pairs?.pairs || [], {
    tradeSizeUsd,
    maxSlippageBps
  });
}
