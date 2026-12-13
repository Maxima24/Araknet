// Price per model: a pricier model must be refused BEFORE any cost when the balance can't
// cover it, and the refusal must say what it needs. No network: nodes and the model's API
// point at a dead port, so reaching either would fail with a different error.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "araknet-pricing-"));
process.env.ARAKNET_DB = join(dir, "test.db");
process.env.ARAKNET_LLM_STORE = join(dir, "llm.json");
process.env.FIBER_PAYMASTER_RPC = "http://127.0.0.1:1";
process.env.FIBER_SERVICE_RPC = "http://127.0.0.1:1";
process.env.FIBER_RESELLER_RPC = "http://127.0.0.1:1";

const llm = await import("../src/llm.js");
const billing = await import("../src/billing.js");
const ledger = await import("../src/ledger.js");

llm.upsertProvider("quick", { provider: "openai", baseUrl: "http://127.0.0.1:1/v1", model: "m", apiKey: "k", label: "Quick" });
llm.upsertProvider("deep", { keyFrom: "quick", model: "m", label: "Deep", price: 3, thinking: true });

test("worst case: 2 answers left, a 3-answer model is refused before any cost, with need and have", async () => {
  ledger.creditAnswers("short", 2);
  await assert.rejects(
    () => billing.chargeForAnswer("short", "sp1", 1, "a hard question", "deep"),
    (e) => e instanceof billing.DomainRefusal && e.httpStatus === 402 && e.details.need === 3 && e.details.have === 2,
  );
  assert.equal(ledger.answersLeft("short"), 2); // nothing debited
  assert.equal(ledger.getRow("sp1", 1, "answer"), undefined); // no charge row, so no invoice
});

test("best case: the same user can still afford the 1-answer default — the refusal was about price", async () => {
  // Gets past the balance gate and reaches the model's (dead) API: a transport error, not a refusal.
  await assert.rejects(
    () => billing.chargeForAnswer("short", "sp1", 2, "an easy question"),
    (e) => !(e instanceof billing.DomainRefusal),
  );
  assert.equal(ledger.answersLeft("short"), 2); // a failed answer costs nothing
});

test("worst case: asking about a page that can't be read refuses at no cost", async () => {
  ledger.creditAnswers("pager", 3);
  // A local address is refused by the reader's guard: no model call, no charge row, no debit.
  await assert.rejects(
    () => billing.chargeForAnswer("pager", "pg1", 1, "Summarize this page.", undefined, "http://127.0.0.1/"),
    (e) => e.httpClass === "refusal" && !(e instanceof billing.DomainRefusal),
  );
  assert.equal(ledger.answersLeft("pager"), 3);
  assert.equal(ledger.getRow("pg1", 1, "answer"), undefined);
});

test("worst case: a short balance refuses before the page is even fetched", async () => {
  ledger.creditAnswers("pager2", 2);
  await assert.rejects(
    () => billing.chargeForAnswer("pager2", "pg2", 1, "Summarize this page.", "deep", "http://127.0.0.1/"),
    (e) => e instanceof billing.DomainRefusal && e.details.need === 3, // the balance gate, not the reader
  );
});
