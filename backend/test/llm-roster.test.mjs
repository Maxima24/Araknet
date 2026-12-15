// The multi-provider roster: the operator can register ANY number of LLMs; users only
// ever see display names. Worst cases: junk slugs, missing fields, disabled/keyless
// providers must be unreachable, and the active default must never dangle.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.ARAKNET_DB = join(mkdtempSync(join(tmpdir(), "araknet-roster-")), "unused.db");
process.env.ARAKNET_LLM_STORE = join(mkdtempSync(join(tmpdir(), "araknet-roster-")), "roster.json");
const llm = await import("../src/llm.js");

test("best case: first provider becomes the default automatically", () => {
  const p = llm.upsertProvider("haiku", { provider: "anthropic", model: "claude-haiku-5-5", apiKey: "k1", label: "Claude Haiku" });
  assert.equal(p.active, true);
  assert.equal(p.keySet, true);
  assert.equal(p.keyHint.startsWith("k1") || p.keyHint.length > 0, true);
});

test("best case: a second provider joins without stealing the default", () => {
  const p = llm.upsertProvider("deepseek", { provider: "openai", baseUrl: "https://api.deepseek.com", model: "deepseek-chat", apiKey: "k2", label: "DeepSeek" });
  assert.equal(p.active, false);
  assert.equal(llm.publicModels().models.length, 2);
  assert.equal(llm.publicModels().default, "haiku");
});

test("best case: activation switches the default", () => {
  llm.setActive("deepseek");
  assert.equal(llm.publicModels().default, "deepseek");
});

test("worst case: users never see keys or URLs in the public list", () => {
  for (const m of llm.publicModels().models) {
    assert.deepEqual(Object.keys(m).sort(), ["description", "label", "name", "price", "thinking"]);
    assert.ok(!JSON.stringify(m).includes("sk-") && !/https?:\/\//.test(JSON.stringify(m)));
  }
});

test("best case: a model carries its own price, and a pricier one can't be the default", () => {
  llm.upsertProvider("quick", { provider: "openai", baseUrl: "https://api.example.org/v1", model: "m-small", apiKey: "sk-q" });
  llm.upsertProvider("deep", { keyFrom: "quick", model: "m-small", label: "Deep", price: 3, thinking: true, description: "Thinks first" });
  const deep = llm.publicModels().models.find((m) => m.name === "deep");
  assert.deepEqual({ price: deep.price, thinking: deep.thinking, description: deep.description }, { price: 3, thinking: true, description: "Thinks first" });
  assert.equal(llm.priceOf("deep"), 3);
  assert.equal(llm.priceOf("quick"), 1);
  assert.equal(llm.listProviders().providers.find((p) => p.name === "deep").keySet, true); // key copied server-side
  assert.throws(() => llm.setActive("deep"), /must cost 1 answer/);
  assert.throws(() => llm.upsertProvider("deep", { price: 0 }), /1 to 20/);
  assert.throws(() => llm.upsertProvider("deep", { price: 2.5 }), /1 to 20/);
  assert.throws(() => llm.upsertProvider("deep", { description: "x".repeat(121) }), /120/);
  assert.throws(() => llm.upsertProvider("other", { keyFrom: "nobody", model: "m", baseUrl: "https://api.example.org/v1" }), /no stored key/);
  llm.removeProvider("deep");
  llm.removeProvider("quick");
});

test("worst case: junk slugs and incomplete providers are rejected", () => {
  assert.throws(() => llm.upsertProvider("Bad Name!", { model: "x", apiKey: "k" }));
  assert.throws(() => llm.upsertProvider("", { model: "x" }));
  assert.throws(() => llm.upsertProvider("nomodel", { provider: "anthropic", apiKey: "k" })); // model required
  assert.throws(() => llm.upsertProvider("nourl", { provider: "openai", model: "m", apiKey: "k" })); // baseUrl required
});

test("worst case: a disabled or keyless provider is not offered and cannot be the default", () => {
  llm.upsertProvider("haiku", { enabled: false });
  assert.equal(llm.publicModels().models.some((m) => m.name === "haiku"), false);
  assert.throws(() => llm.setActive("haiku"));
  llm.upsertProvider("keyless", { provider: "openai", baseUrl: "https://x.example", model: "m" });
  assert.equal(llm.publicModels().models.some((m) => m.name === "keyless"), false);
  assert.throws(() => llm.setActive("keyless"));
});

test("worst case: asking through an unknown or disabled model name fails fast", async () => {
  assert.equal(llm.hasModel("ghost"), false);
  assert.equal(llm.hasModel("haiku"), false); // disabled above
  await assert.rejects(llm.answer("q", "ghost"), /not available/);
});

test("worst case: deleting the default reassigns it instead of dangling", () => {
  llm.removeProvider("deepseek");
  const roster = llm.listProviders();
  assert.notEqual(roster.active, "deepseek");
  assert.throws(() => llm.removeProvider("deepseek")); // already gone
});

test("worst case: an answer that reached its token limit is marked as cut off, a whole one isn't", async () => {
  const { createServer } = await import("node:http");
  let finish = "length";
  let content = "Looser censorship allowed public discussion of";
  const seen = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seen.push(JSON.parse(body).max_tokens);
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content }, finish_reason: finish }] }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    llm.upsertProvider("local", { provider: "openai", baseUrl: `http://127.0.0.1:${server.address().port}/v1`, model: "m", apiKey: "k" });
    const cutOff = await llm.answer("summarise", "local");
    assert.ok(cutOff.endsWith(llm.CUT_NOTE), cutOff);
    content = '```document title="Summary"\n# The Soviet Union\n\nLooser censorship allowed';
    assert.ok((await llm.answer("summarise", "local")).endsWith("allowed\n```" + llm.CUT_NOTE)); // the document is closed first
    content = "Looser censorship allowed public discussion of";
    finish = "stop";
    assert.equal(await llm.answer("summarise", "local"), "Looser censorship allowed public discussion of");
    const { config } = await import("../src/config.js");
    assert.ok(seen.length === 3 && seen.every((n) => n === config.llm.maxAnswerTokens)); // the default ceiling when the operator sets none
  } finally {
    llm.removeProvider("local");
    server.close();
  }
});
