// Provider-agnostic answer production. One interface: answer(question) → string.
// Two drivers: Anthropic (Messages API via the official SDK) and any
// /chat/completions-compatible endpoint (DeepSeek, OpenAI, Groq, OpenRouter, ...).
// Switching vendors is an env change (LLM_PROVIDER / LLM_BASE_URL / LLM_API_KEY / LLM_MODEL).
// This module must never know payments exist.
import { readFileSync, writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config.js";

const SYSTEM =
  "You are Araknet, a pay-per-answer assistant. Give the direct, correct answer to the " +
  "question first, concisely. No preamble, no follow-up questions.";

// Runtime-configurable from the operator dashboard (frontend/admin.html, ADMIN_TOKEN-guarded).
// Persisted to backend/llm.local.json (gitignored, mode 600) so restarts keep it; env is the fallback.
const LOCAL = new URL("../llm.local.json", import.meta.url);
try {
  Object.assign(config.llm, JSON.parse(readFileSync(LOCAL, "utf8")));
} catch {}

export function describeConfig() {
  const { provider, baseUrl, model, maxAnswerTokens, apiKey } = config.llm;
  // The key itself never leaves the server — only whether one is set and a short hint.
  return { provider, baseUrl, model, maxAnswerTokens, keySet: !!apiKey, keyHint: apiKey ? `${apiKey.slice(0, 7)}…` : null };
}

export function configure(partial = {}) {
  for (const k of ["provider", "baseUrl", "apiKey", "model"])
    if (typeof partial[k] === "string" && partial[k].trim()) config.llm[k] = partial[k].trim();
  if (partial.maxAnswerTokens) config.llm.maxAnswerTokens = Number(partial.maxAnswerTokens);
  writeFileSync(LOCAL, JSON.stringify(config.llm, null, 2) + "\n", { mode: 0o600 });
  return describeConfig();
}

let anthropicClient;
let anthropicClientFor = "";

export async function answer(question) {
  const { provider, baseUrl, apiKey, model, maxAnswerTokens } = config.llm;
  if (!apiKey) throw new Error("LLM_API_KEY (or ANTHROPIC_API_KEY) is not set — see backend/.env.example");

  if (provider === "anthropic") {
    if (anthropicClientFor !== apiKey + baseUrl) {
      anthropicClient = new Anthropic({ apiKey, ...(baseUrl ? { baseURL: baseUrl } : {}) });
      anthropicClientFor = apiKey + baseUrl; // rebuilt when the dashboard rotates the key
    }
    const msg = await anthropicClient.messages.create({
      model,
      max_tokens: maxAnswerTokens,
      system: SYSTEM,
      messages: [{ role: "user", content: question }],
    });
    const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    if (!text) throw new Error(`llm (${model}) returned no text (stop_reason ${msg.stop_reason})`);
    return text;
  }

  // openai-compatible driver
  if (!baseUrl) throw new Error(`LLM_BASE_URL required for provider "${provider}"`);
  const res = await fetch(`${baseUrl.replace(/\/+$/, "")}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      max_tokens: maxAnswerTokens,
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: question },
      ],
    }),
  });
  if (!res.ok) throw new Error(`llm http ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("llm returned no content");
  return text;
}
