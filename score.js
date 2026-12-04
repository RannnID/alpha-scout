/**
 * score.js — transparent scoring model for newly launched tokens.
 *
 * Every score is 0-100 and comes with human-readable reasons, so a human
 * can always see WHY a token scored the way it did. The model encodes a
 * few hard-won lessons from watching memecoin launches:
 *
 *  - Liquidity below ~$30k means you probably cannot exit. Hard gate.
 *  - Volume many times larger than market cap is a wash-trading smell.
 *  - A token that already did +2,000% in an hour is not "early" anymore.
 *  - Being minutes old is the whole point of early detection.
 *
 * This is a detection aid, not financial advice.
 */

export const GATES = {
  minLiquidityUsd: 30_000,
  maxMarketCapUsd: 5_000_000,
};

/**
 * @param {object} t normalized token (see sources.js)
 * @returns {{score:number, verdict:string, reasons:string[], gated:boolean}}
 */
export function scoreToken(t) {
  const reasons = [];
  let score = 0;

  // --- Hard gates -----------------------------------------------------
  if (t.liquidityUsd != null && t.liquidityUsd < GATES.minLiquidityUsd) {
    return {
      score: 0,
      verdict: "SKIP",
      gated: true,
      reasons: [`liquidity $${fmt(t.liquidityUsd)} below $${fmt(GATES.minLiquidityUsd)} gate — exit would be unreliable`],
    };
  }
  if (t.marketCapUsd != null && t.marketCapUsd > GATES.maxMarketCapUsd) {
    return {
      score: 0,
      verdict: "SKIP",
      gated: true,
      reasons: [`market cap $${fmt(t.marketCapUsd)} above $${fmt(GATES.maxMarketCapUsd)} — not early anymore`],
    };
  }

  // --- Age: earlier is better ----------------------------------------
  if (t.ageMinutes != null) {
    if (t.ageMinutes <= 15) { score += 25; reasons.push(`born ${Math.round(t.ageMinutes)}m ago — very early (+25)`); }
    else if (t.ageMinutes <= 60) { score += 18; reasons.push(`born ${Math.round(t.ageMinutes)}m ago — early (+18)`); }
    else if (t.ageMinutes <= 360) { score += 10; reasons.push(`born ${Math.round(t.ageMinutes / 60)}h ago (+10)`); }
    else if (t.ageMinutes <= 1440) { score += 4; reasons.push(`born ${Math.round(t.ageMinutes / 60)}h ago (+4)`); }
    else reasons.push(`born ${Math.round(t.ageMinutes / 1440)}d ago — no age bonus`);
  }

  // --- Liquidity depth -------------------------------------------------
  if (t.liquidityUsd != null) {
    if (t.liquidityUsd >= 250_000) { score += 20; reasons.push(`deep liquidity $${fmt(t.liquidityUsd)} (+20)`); }
    else if (t.liquidityUsd >= 100_000) { score += 15; reasons.push(`solid liquidity $${fmt(t.liquidityUsd)} (+15)`); }
    else if (t.liquidityUsd >= 50_000) { score += 10; reasons.push(`ok liquidity $${fmt(t.liquidityUsd)} (+10)`); }
    else { score += 5; reasons.push(`thin-but-passing liquidity $${fmt(t.liquidityUsd)} (+5)`); }
  }

  // --- Volume / market-cap ratio --------------------------------------
  if (t.volume24hUsd != null && t.marketCapUsd) {
    const ratio = t.volume24hUsd / t.marketCapUsd;
    if (ratio > 5) { score -= 15; reasons.push(`volume is ${ratio.toFixed(1)}x market cap — wash-trading smell (-15)`); }
    else if (ratio >= 1) { score += 12; reasons.push(`healthy volume/mcap ratio ${ratio.toFixed(1)}x (+12)`); }
    else if (ratio >= 0.3) { score += 6; reasons.push(`moderate volume/mcap ratio ${ratio.toFixed(1)}x (+6)`); }
    else reasons.push(`low volume/mcap ratio ${ratio.toFixed(2)}x (+0)`);
  }

  // --- Momentum: alive but not already mooned --------------------------
  if (t.changeH1 != null) {
    if (t.changeH1 >= 500) { score -= 10; reasons.push(`already +${Math.round(t.changeH1)}% in 1h — late, not early (-10)`); }
    else if (t.changeH1 >= 30) { score += 15; reasons.push(`strong live momentum +${Math.round(t.changeH1)}% in 1h (+15)`); }
    else if (t.changeH1 >= 5) { score += 10; reasons.push(`moving up +${Math.round(t.changeH1)}% in 1h (+10)`); }
    else if (t.changeH1 >= -10) { score += 3; reasons.push(`roughly flat in 1h (${t.changeH1.toFixed(1)}%) (+3)`); }
    else { score -= 8; reasons.push(`falling ${t.changeH1.toFixed(1)}% in 1h (-8)`); }
  }

  // --- Social / listing signals ----------------------------------------
  if (t.hasProfile) { score += 8; reasons.push("has a DexScreener token profile — project put up links/info (+8)"); }
  if (t.isBoosted) { score += 7; reasons.push("boosted on DexScreener — team is spending on visibility (+7)"); }
  if (t.hasSocials) { score += 5; reasons.push("social links present (+5)"); }

  score = Math.max(0, Math.min(100, score));

  const verdict = score >= 70 ? "HOT" : score >= 45 ? "INTERESTING" : score >= 25 ? "WATCH" : "PASS";
  return { score, verdict, reasons, gated: false };
}

function fmt(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "k";
  return String(Math.round(n));
}
