import test from "node:test";
import assert from "node:assert/strict";
import {
  BASE_USDC_ADDRESS,
  evaluateStockSpreadAndPoolGuard,
  buildBaseDexSwapLinks
} from "../src/poolguard.mjs";

test("evaluateStockSpreadAndPoolGuard normalizes ERC-8056 8x multiplier and builds safe-size DEX deep-links", () => {
  const token = {
    symbol: "SNDKc",
    name: "SanDisk Corporation",
    contract_address: "0xb200000000000000000000000000000000008888",
    multiplier: 8.0,
    nav_price: 800.0,
    paused_features: []
  };
  const pairs = [
    {
      chainId: "base",
      dexId: "aerodrome",
      pairAddress: "0xpair1",
      baseToken: { address: token.contract_address },
      priceUsd: "792.00",
      liquidity: { usd: 2_000_000 },
      volume: { h24: 4_500_000 }
    }
  ];

  const out = evaluateStockSpreadAndPoolGuard(token, pairs, { tradeSizeUsd: 10000, maxSlippageBps: 50 });
  assert.equal(out.isMultiplierNonOne, true);
  assert.equal(out.effectiveUnderlyingShareUsd, 99);
  assert.equal(out.spreadBps, -100);
  assert.equal(out.poolGuard.agentAction, "SPLIT_ORDER");
  assert.equal(out.swapRoutes.canRoute, true);
  assert.equal(out.swapRoutes.safeUsdcAmount, out.poolGuard.safeMaxTradeUsd.at50bps);
  assert.match(out.swapRoutes.aerodromeUrl, new RegExp(`^https://aerodrome\\.finance/swap\\?from=${BASE_USDC_ADDRESS}`));
  assert.match(out.swapRoutes.uniswapUrl, new RegExp(`^https://app\\.uniswap\\.org/swap\\?chain=base&inputCurrency=${BASE_USDC_ADDRESS}`));
});

test("buildBaseDexSwapLinks blocks routing when token is paused or pool is empty", () => {
  const blocked = buildBaseDexSwapLinks({
    contractAddress: "0xb200000000000000000000000000000000008888",
    tradeSizeUsd: 5000,
    safeMaxUsd: 4000,
    isPaused: true,
    poolCount: 1
  });
  assert.equal(blocked.canRoute, false);
  assert.equal(blocked.aerodromeUrl, null);
  assert.equal(blocked.uniswapUrl, null);
});
