/**
 * sources.js — public, key-less data sources.
 *
 * Everything here reads public REST endpoints that need no API key:
 *  - DexScreener token profiles (tokens whose teams just published info)
 *  - DexScreener token boosts (tokens whose teams just paid for visibility)
 *  - DexScreener pairs by token address (fresh price/liquidity/momentum)
 *
 * Pair data is fetched in ONE batched call per chain (the tokens/v1
 * endpoint accepts up to 30 comma-separated addresses) — firing one
 * request per token gets rate-limited and is slower anyway.
 *
 * All fetchers return normalized token objects:
 * {
 *   chain, address, name, symbol, pairAddress,
 *   priceUsd, marketCapUsd, liquidityUsd, volume24hUsd,
 *   changeM5, changeH1, changeH24, ageMinutes,
 *   hasProfile, isBoosted, hasSocials, url
 * }
 */

const DS = "https://api.dexscreener.com";

async function getJson(url, timeoutMs = 10_000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

/** Tokens that just published a profile on DexScreener. */
export async function fetchProfileTokens() {
  const data = await getJson(`${DS}/token-profiles/latest/v1`);
  return (data || []).map((p) => ({
    chain: p.chainId,
    address: p.tokenAddress,
    hasProfile: true,
    isBoosted: false,
    hasSocials: Array.isArray(p.links) && p.links.length > 0,
  }));
}

/** Tokens currently boosted on DexScreener. */
export async function fetchBoostedTokens() {
  const data = await getJson(`${DS}/token-boosts/latest/v1`);
  return (data || []).map((p) => ({
    chain: p.chainId,
    address: p.tokenAddress,
    hasProfile: false,
    isBoosted: true,
    hasSocials: Array.isArray(p.links) && p.links.length > 0,
  }));
}

function normalizePair(stub, p) {
  return {
    ...stub,
    name: p.baseToken?.name ?? "Unknown",
    symbol: p.baseToken?.symbol ?? "?",
    pairAddress: p.pairAddress,
    priceUsd: p.priceUsd != null ? Number(p.priceUsd) : null,
    marketCapUsd: p.marketCap ?? p.fdv ?? null,
    liquidityUsd: p.liquidity?.usd ?? null,
    volume24hUsd: p.volume?.h24 ?? null,
    changeM5: p.priceChange?.m5 ?? null,
    changeH1: p.priceChange?.h1 ?? null,
    changeH24: p.priceChange?.h24 ?? null,
    ageMinutes: p.pairCreatedAt ? (Date.now() - p.pairCreatedAt) / 60_000 : null,
    url: p.url,
  };
}

/**
 * Enrich a list of stubs with live pair data.
 * One batched tokens/v1 call per chain; for tokens with several pairs,
 * the pair with the highest liquidity wins.
 */
export async function enrichTokens(stubs) {
  const byChain = new Map();
  for (const stub of stubs) {
    if (!byChain.has(stub.chain)) byChain.set(stub.chain, []);
    byChain.get(stub.chain).push(stub);
  }
  const out = [];
  for (const [chain, chainStubs] of byChain) {
    const addresses = chainStubs.map((s) => s.address).join(",");
    let pairs;
    try {
      pairs = await getJson(`${DS}/tokens/v1/${chain}/${addresses}`);
    } catch {
      continue; // one chain failing must not sink the whole pass
    }
    if (!Array.isArray(pairs)) continue;
    const bestByAddress = new Map();
    for (const p of pairs) {
      const addr = p.baseToken?.address;
      if (!addr) continue;
      const prev = bestByAddress.get(addr);
      if (!prev || (p.liquidity?.usd ?? 0) > (prev.liquidity?.usd ?? 0)) {
        bestByAddress.set(addr, p);
      }
    }
    for (const stub of chainStubs) {
      const pair = bestByAddress.get(stub.address);
      if (pair) out.push(normalizePair(stub, pair));
    }
  }
  return out;
}

/**
 * One discovery pass: merge profile + boost feeds, dedupe by
 * chain:address, enrich each unique token with pair data.
 */
export async function discover({ chains = ["bsc", "base", "solana"], limit = 30 } = {}) {
  const [profiles, boosts] = await Promise.allSettled([fetchProfileTokens(), fetchBoostedTokens()]);
  const stubs = new Map();
  for (const result of [profiles, boosts]) {
    if (result.status !== "fulfilled") continue;
    for (const stub of result.value) {
      if (!chains.includes(stub.chain)) continue;
      const key = `${stub.chain}:${stub.address}`;
      const prev = stubs.get(key);
      stubs.set(
        key,
        prev
          ? { ...prev, hasProfile: prev.hasProfile || stub.hasProfile, isBoosted: prev.isBoosted || stub.isBoosted, hasSocials: prev.hasSocials || stub.hasSocials }
          : stub
      );
    }
  }
  return enrichTokens([...stubs.values()].slice(0, limit));
}
