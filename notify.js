/**
 * notify.js — alert sinks: terminal (always) and Telegram (optional).
 *
 * Telegram is enabled only when TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID
 * are present in the environment. No other configuration is needed.
 */

export function formatAlert(token, result, kind) {
  const tag = kind === "five-x" ? "5X MOVE" : "NEW";
  const lines = [
    `[${tag}] ${token.name} ($${token.symbol}) — score ${result.score}/100 ${result.verdict}`,
    `chain: ${token.chain}  contract: ${token.address}`,
    `price: ${token.priceUsd != null ? "$" + token.priceUsd : "?"}  mcap: ${usd(token.marketCapUsd)}  liq: ${usd(token.liquidityUsd)}`,
    `1h: ${pct(token.changeH1)}  24h: ${pct(token.changeH24)}  vol24h: ${usd(token.volume24hUsd)}`,
    ...result.reasons.map((r) => `  - ${r}`),
    token.url ? `chart: ${token.url}` : "",
    "Detection only — not financial advice. Always audit the contract yourself.",
  ];
  return lines.filter(Boolean).join("\n");
}

export function printAlert(text) {
  console.log("\n" + text + "\n");
}

export async function sendTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return false;
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    signal: AbortSignal.timeout(10_000),
  });
  return res.ok;
}

function usd(n) {
  if (n == null) return "?";
  if (n >= 1_000_000) return "$" + (n / 1_000_000).toFixed(2) + "M";
  if (n >= 1_000) return "$" + (n / 1_000).toFixed(1) + "k";
  return "$" + Math.round(n);
}

function pct(n) {
  return n == null ? "?" : (n >= 0 ? "+" : "") + n.toFixed(1) + "%";
}
