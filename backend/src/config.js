// Araknet backend configuration.
// Node roles follow the PRD: A = paymaster (holds prepaid user balances),
// B = AI-service node (paid per answer), C = reseller node (commission split).
// RPC ports follow the fnn v0.10.1 runbook port table.
import { readFileSync } from "node:fs";

// Load backend/.env (gitignored) so every entrypoint — server, scripts, respawned
// lab instances — sees the same environment. Existing env vars win.
try {
  for (const line of readFileSync(new URL("../.env", import.meta.url), "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*(?:#.*)?$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {}

export const config = {
  // fnn JSON-RPC endpoints (localhost only — never bind these publicly)
  nodes: {
    paymaster: process.env.FIBER_PAYMASTER_RPC || "http://127.0.0.1:8227",
    service: process.env.FIBER_SERVICE_RPC || "http://127.0.0.1:8237",
    reseller: process.env.FIBER_RESELLER_RPC || "http://127.0.0.1:8247",
  },

  // Per-answer price in shannons (1 CKB = 100_000_000 shannons).
  // Default 0.1 CKB per answer.
  priceShannons: BigInt(process.env.PRICE_SHANNONS || 10_000_000),

  // Reseller commission as a fraction of the answer price (0.10 = 10%).
  resellerCommission: Number(process.env.RESELLER_COMMISSION || 0.10),
  resellerEnabled: process.env.RESELLER_ENABLED !== "0",

  // LLM: provider-agnostic (SPEC §1). "anthropic" or "openai" (any /chat/completions-
  // compatible endpoint: OpenAI, DeepSeek, Groq, OpenRouter, ...). Real API only — no mock.
  llm: {
    provider: process.env.LLM_PROVIDER || "anthropic",
    baseUrl: process.env.LLM_BASE_URL || "",
    apiKey: process.env.LLM_API_KEY || process.env.ANTHROPIC_API_KEY || "",
    model: process.env.LLM_MODEL || "claude-haiku-5-5",
    // A ceiling, not a target: a short answer costs the same under any ceiling. 1024-1536 cut
    // detailed answers off mid-sentence; 8192 fits a long summary or document.
    maxAnswerTokens: Number(process.env.MAX_ANSWER_TOKENS || 8192),
  },

  // send_payment timeout (seconds). Runbook: always set explicitly.
  paymentTimeoutSecs: 10,
  // get_payment polling interval (ms). Runbook: 50–100ms.
  pollIntervalMs: 100,
  // Give up polling after this long (payment itself times out server-side).
  pollDeadlineMs: 15_000,

  dbPath: process.env.ARAKNET_DB || new URL("../araknet.db", import.meta.url).pathname,
  // Channel balances when the books started (written by scripts/open-channels.mjs).
  baselinePath: process.env.ARAKNET_BASELINE || new URL("../../infra/channel-baseline.json", import.meta.url).pathname,

  // Outside resellers (Amendment 3): nodes run by other people, paid their commission by keysend.
  // A gitignored JSON file: [{ "code": "warung-sari", "name": "Warung Sari", "pubkey": "02…" }].
  resellersPath: process.env.ARAKNET_RESELLERS || new URL("../resellers.local.json", import.meta.url).pathname,
  // The paymaster's public address (/ip4/…/tcp/…/p2p/…) once it is on a public server, shown to
  // people who pay from their own Fiber wallet so their node can connect or open a channel.
  publicNodeAddress: process.env.PUBLIC_NODE_ADDRESS || "",
  // The same node for Fiber wallets running inside a browser (Amendment 4), which can only dial
  // secure WebSocket: /dns4/fiber.<site>/tcp/443/wss/p2p/…, written by make-paymaster-public.sh.
  publicWssAddress: process.env.PUBLIC_WSS_ADDRESS || "",
  // At most this many outside channels on the paymaster at once: it funds its side of each one
  // from its own testnet CKB.
  outsideChannelCap: Number(process.env.OUTSIDE_CHANNEL_CAP || 40),
  // A CKB RPC with the indexer, to read the paymaster's on-chain balance (same one the nodes use).
  ckbRpcUrl: process.env.CKB_RPC_URL || "https://testnet.ckbapp.dev/",
  // the CKB JSON-RPC browser wallets should use (the hosted site's cache at /ckb-rpc); empty: the public node
  publicCkbRpcUrl: process.env.PUBLIC_CKB_RPC_URL || "",
  port: Number(process.env.PORT || 3001),
  // Only the web frontend on the same machine talks to the backend; never listen publicly.
  host: process.env.HOST || "127.0.0.1",
};

export const SHANNONS_PER_CKB = 100_000_000n;

export function toHexShannons(amount) {
  return "0x" + BigInt(amount).toString(16);
}
