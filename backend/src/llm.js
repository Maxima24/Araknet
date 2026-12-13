// Provider-agnostic answer production — a ROSTER of LLM providers, not a single one.
// The operator manages the roster from the admin dashboard (public/admin.html,
// ADMIN_TOKEN-guarded); it persists to gitignored backend/llm.local.json (mode 600).
// Each entry: {provider: "anthropic"|"openai", baseUrl, apiKey, model, label, enabled}.
// One entry is the default ("active"); /api/ask may name any enabled entry per request.
// Env vars (LLM_PROVIDER/LLM_BASE_URL/LLM_API_KEY/LLM_MODEL) remain a fallback default.
// This module must never know payments exist.
import { readFileSync, writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config.js";

const SYSTEM =
  "You are Araknet, a pay-per-answer assistant. Give the direct, correct answer to the " +
  "question first, concisely. No preamble, no follow-up questions.";

// ARAKNET_LLM_STORE overrides the store path (tests isolate into a temp file).
const LOCAL = new URL(process.env.ARAKNET_LLM_STORE ?? "../llm.local.json", import.meta.url);
const NAME_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;

let roster = { active: null, providers: {} };
try {
  const saved = JSON.parse(readFileSync(LOCAL, "utf8"));
  if (saved.providers) roster = saved;
  else if (saved.apiKey) roster = { active: "default", providers: { default: { label: saved.model, enabled: true, ...saved } } };
} catch {}

const persist = () => writeFileSync(LOCAL, JSON.stringify(roster, null, 2) + "\n", { mode: 0o600 });
const masked = (name, p) => ({
  name, provider: p.provider, baseUrl: p.baseUrl ?? "", model: p.model,
  label: p.label || p.model, enabled: p.enabled !== false,
  maxAnswerTokens: p.maxAnswerTokens ?? config.llm.maxAnswerTokens,
  keySet: !!p.apiKey, keyHint: p.apiKey ? `${p.apiKey.slice(0, 7)}…` : null,
  active: roster.active === name,
});

function envProvider() {
  const { provider, baseUrl, apiKey, model, maxAnswerTokens } = config.llm;
  return apiKey ? { provider, baseUrl, apiKey, model, maxAnswerTokens, label: model, enabled: true } : null;
}

export const hasModel = (name) => roster.providers[name]?.enabled !== undefined && roster.providers[name].enabled !== false;

export function listProviders() {
  return {
    active: roster.active,
    envFallback: !!envProvider() && !roster.active,
    providers: Object.entries(roster.providers).map(([n, p]) => masked(n, p)),
  };
}

// What consumers may see: display names only — no keys, no URLs.
export function publicModels() {
  const models = Object.entries(roster.providers)
    .filter(([, p]) => p.enabled !== false && p.apiKey)
    .map(([name, p]) => ({ name, label: p.label || p.model }));
  return { models, default: roster.active ?? (envProvider() ? "env-default" : null) };
}

export function upsertProvider(name, patch = {}) {
  if (!NAME_RE.test(name ?? "")) throw new Error("name must be a short lowercase slug (a-z, 0-9, -)");
  const prev = roster.providers[name] ?? {};
  const next = { ...prev };
  for (const k of ["provider", "baseUrl", "apiKey", "model", "label"])
    if (typeof patch[k] === "string" && patch[k].trim()) next[k] = patch[k].trim();
  if (patch.maxAnswerTokens) next.maxAnswerTokens = Number(patch.maxAnswerTokens);
  if (typeof patch.enabled === "boolean") next.enabled = patch.enabled;
  if (!next.provider) next.provider = "openai";
  if (!next.model) throw new Error("model is required");
  if (next.provider !== "anthropic" && !next.baseUrl) throw new Error("baseUrl is required for openai-compatible providers");
  roster.providers[name] = next;
  roster.active ??= name; // first provider becomes the default
  persist();
  return masked(name, next);
}

export function removeProvider(name) {
  if (!roster.providers[name]) throw new Error(`no provider named ${name}`);
  delete roster.providers[name];
  if (roster.active === name) roster.active = Object.keys(roster.providers)[0] ?? null;
  persist();
}

export function setActive(name) {
  const p = roster.providers[name];
  if (!p || p.enabled === false || !p.apiKey) throw new Error(`${name} is not an enabled, key-bearing provider`);
  roster.active = name;
  persist();
  return masked(name, p);
}

function resolve(name) {
  if (name) {
    const p = roster.providers[name];
    return p && p.enabled !== false && p.apiKey ? p : null;
  }
  const act = roster.active && roster.providers[roster.active];
  if (act && act.enabled !== false && act.apiKey) return act;
  return envProvider();
}

const clients = new Map(); // anthropic client per key+baseUrl

export async function answer(question, providerName) {
  const p = resolve(providerName);
  if (!p)
    throw new Error(
      providerName
        ? `model "${providerName}" is not available`
        : "no LLM provider configured — add one in the operator dashboard (/admin.html)",
    );
  const maxTokens = p.maxAnswerTokens ?? config.llm.maxAnswerTokens;

  if (p.provider === "anthropic") {
    const ck = p.apiKey + (p.baseUrl ?? "");
    if (!clients.has(ck)) clients.set(ck, new Anthropic({ apiKey: p.apiKey, ...(p.baseUrl ? { baseURL: p.baseUrl } : {}) }));
    const msg = await clients.get(ck).messages.create({
      model: p.model, max_tokens: maxTokens, system: SYSTEM,
      messages: [{ role: "user", content: question }],
    });
    const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    if (!text) throw new Error(`llm (${p.model}) returned no text (stop_reason ${msg.stop_reason})`);
    return text;
  }

  // openai-compatible driver (DeepSeek, Groq, OpenRouter, OpenAI, ...)
  const url = `${p.baseUrl.replace(/\/+$/, "")}/chat/completions`;
  // OpenRouter reasoning models think before answering, and thinking shares the max_tokens
  // budget, so a long question can return empty content. Ask for no thinking; models where
  // thinking is mandatory reject "none" with a 400, so fall back to "low" once.
  const efforts = isOpenRouter(url) ? ["none", "low"] : [null];
  let res;
  for (const effort of efforts) {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${p.apiKey}` },
      body: JSON.stringify({
        model: p.model, max_tokens: maxTokens,
        messages: [{ role: "system", content: SYSTEM }, { role: "user", content: question }],
        ...(effort ? { reasoning: { effort } } : {}),
      }),
    });
    if (res.status !== 400 || effort !== "none") break;
    await res.text(); // drain the rejected response before retrying
  }
  if (!res.ok) throw new Error(`llm http ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error(`llm returned no content (finish_reason ${data.choices?.[0]?.finish_reason ?? "unknown"})`);
  return text;
}

function isOpenRouter(url) {
  try { return /(^|\.)openrouter\.ai$/.test(new URL(url).hostname); } catch { return false; }
}
