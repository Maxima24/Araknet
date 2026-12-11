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
    assert.deepEqual(Object.keys(m).sort(), ["label", "name"]);
  }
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
