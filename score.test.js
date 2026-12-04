import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreToken } from "./score.js";

const base = {
  chain: "bsc",
  address: "0xabc",
  name: "Test",
  symbol: "TST",
  priceUsd: 0.001,
  marketCapUsd: 500_000,
  liquidityUsd: 120_000,
  volume24hUsd: 600_000,
  changeH1: 40,
  changeH24: 120,
  ageMinutes: 30,
  hasProfile: true,
  isBoosted: false,
  hasSocials: true,
};

test("healthy young token scores INTERESTING or better", () => {
  const r = scoreToken(base);
  assert.equal(r.gated, false);
  assert.ok(r.score >= 45, `score was ${r.score}`);
  assert.ok(r.reasons.length >= 4);
});

test("thin liquidity is hard-gated", () => {
  const r = scoreToken({ ...base, liquidityUsd: 5_000 });
  assert.equal(r.gated, true);
  assert.equal(r.verdict, "SKIP");
});

test("huge market cap is hard-gated", () => {
  const r = scoreToken({ ...base, marketCapUsd: 40_000_000 });
  assert.equal(r.gated, true);
});

test("wash-trading volume ratio is penalized", () => {
  const washed = scoreToken({ ...base, volume24hUsd: 4_000_000 }); // 8x mcap
  const healthy = scoreToken(base);
  assert.ok(washed.score < healthy.score);
  assert.ok(washed.reasons.some((x) => x.includes("wash")));
});

test("already-mooned token is penalized vs fresh mover", () => {
  const mooned = scoreToken({ ...base, changeH1: 1500 });
  const fresh = scoreToken(base);
  assert.ok(mooned.score < fresh.score);
});

test("very young token outscores a day-old one", () => {
  const young = scoreToken({ ...base, ageMinutes: 10 });
  const old = scoreToken({ ...base, ageMinutes: 1400 });
  assert.ok(young.score > old.score);
});

test("score is always clamped to 0..100", () => {
  const r = scoreToken({
    ...base,
    ageMinutes: 5,
    liquidityUsd: 900_000,
    volume24hUsd: 500_000,
    changeH1: 100,
    isBoosted: true,
  });
  assert.ok(r.score <= 100 && r.score >= 0);
});
