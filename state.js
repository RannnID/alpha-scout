/**
 * state.js — tiny JSON-file dedupe store.
 *
 * Remembers which tokens were already alerted (and at what market cap)
 * so the agent never spams the same token twice — except when a token
 * moves >= 5x from its first alert, which is worth one more alert.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

export class State {
  constructor(path) {
    this.path = path;
    this.seen = {};
    if (existsSync(path)) {
      try {
        this.seen = JSON.parse(readFileSync(path, "utf8")).seen || {};
      } catch {
        this.seen = {};
      }
    }
  }

  key(token) {
    return `${token.chain}:${token.address}`;
  }

  /**
   * Decide whether to alert for this token now.
   * @returns {"new"|"five-x"|null}
   */
  shouldAlert(token) {
    const prev = this.seen[this.key(token)];
    if (!prev) return "new";
    if (
      token.marketCapUsd != null &&
      prev.marketCapUsd > 0 &&
      token.marketCapUsd >= prev.marketCapUsd * 5
    ) {
      return "five-x";
    }
    return null;
  }

  record(token, score) {
    this.seen[this.key(token)] = {
      symbol: token.symbol,
      marketCapUsd: token.marketCapUsd,
      score,
      alertedAt: new Date().toISOString(),
    };
    this.save();
  }

  save() {
    writeFileSync(this.path, JSON.stringify({ seen: this.seen }, null, 2));
  }
}
