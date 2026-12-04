#!/usr/bin/env node
/**
 * alpha-scout — an autonomous early-token detection agent.
 *
 * Polls public, key-less feeds (DexScreener profiles + boosts) across
 * BSC, Base and Solana, enriches each fresh token with live pair data,
 * scores it with a transparent model (see score.js), and alerts on the
 * ones that pass the gates — once per token, and once more if it later
 * moves 5x from the first alert.
 *
 * Usage:
 *   node index.js            # run forever, polling every POLL_SECONDS
 *   node index.js --once     # a single discovery pass, then exit
 *
 * Config (environment):
 *   CHAINS=bsc,base,solana   chains to watch
 *   MIN_SCORE=45             only alert at or above this score
 *   POLL_SECONDS=300         delay between passes in loop mode
 *   STATE_FILE=./state.json  dedupe store
 *   TELEGRAM_BOT_TOKEN=      optional Telegram alerts
 *   TELEGRAM_CHAT_ID=        optional Telegram alerts
 *
 * Detection only — not financial advice. Most new tokens go to zero.
 */
import { discover } from "./sources.js";
import { scoreToken } from "./score.js";
import { State } from "./state.js";
import { formatAlert, printAlert, sendTelegram } from "./notify.js";

const CHAINS = (process.env.CHAINS || "bsc,base,solana").split(",").map((s) => s.trim());
const MIN_SCORE = Number(process.env.MIN_SCORE || 45);
const POLL_SECONDS = Number(process.env.POLL_SECONDS || 300);
const state = new State(process.env.STATE_FILE || "./state.json");

export async function runOnce({ quiet = false } = {}) {
  const tokens = await discover({ chains: CHAINS });
  let alerted = 0;
  for (const token of tokens) {
    const result = scoreToken(token);
    if (result.gated || result.score < MIN_SCORE) continue;
    const kind = state.shouldAlert(token);
    if (!kind) continue;
    const text = formatAlert(token, result, kind);
    printAlert(text);
    await sendTelegram(text).catch(() => {});
    state.record(token, result.score);
    alerted++;
  }
  if (!quiet) {
    console.log(`[alpha-scout] pass complete: ${tokens.length} tokens checked, ${alerted} alert(s), min score ${MIN_SCORE}, chains ${CHAINS.join("/")}`);
  }
  return { checked: tokens.length, alerted };
}

const once = process.argv.includes("--once");

if (once) {
  await runOnce();
} else {
  console.log(`[alpha-scout] watching ${CHAINS.join(", ")} every ${POLL_SECONDS}s — Ctrl+C to stop`);
  for (;;) {
    try {
      await runOnce({ quiet: true });
    } catch (err) {
      console.error("[alpha-scout] pass failed:", err.message);
    }
    await new Promise((r) => setTimeout(r, POLL_SECONDS * 1000));
  }
}
