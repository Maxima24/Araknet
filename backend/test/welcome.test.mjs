// Starter answers (Amendment 3): a new visitor gets 3 answers once; fresh ids are limited per
// address and per day; starter answers are never paid out as a refund. No network needed: every
// refusal here happens before a node is contacted (nodes point at a dead port).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "araknet-welcome-"));
process.env.ARAKNET_DB = join(dir, "test.db");
process.env.ARAKNET_LLM_STORE = join(dir, "llm.json");
process.env.FIBER_PAYMASTER_RPC = "http://127.0.0.1:1";
process.env.FIBER_SERVICE_RPC = "http://127.0.0.1:1";
process.env.FIBER_RESELLER_RPC = "http://127.0.0.1:1";

const billing = await import("../src/billing.js");
const ledger = await import("../src/ledger.js");
const DAY = Date.parse("2026-12-14T09:00:00Z");

test("best case: a new visitor gets 3 starter answers, once", () => {
  assert.deepEqual(billing.welcome("new1", "198.51.100.1", DAY), { granted: 3, answersLeft: 3 });
  assert.deepEqual(billing.welcome("new1", "198.51.100.1", DAY), { granted: 0, answersLeft: 3 });
  const row = billing.receiptsWithAnswers("new1")[0];
  assert.equal(row.welcome, true);
  assert.equal(row.answers, 3);
});

test("worst case: someone who already topped up is not new", () => {
  billing.topUp("old1", 5);
  assert.deepEqual(billing.welcome("old1", "198.51.100.2", DAY), { granted: 0, answersLeft: 5 });
});

test("worst case: fresh ids from one address stop at 20 a day, and start again the next day", () => {
  for (let i = 0; i < 20; i++) assert.equal(billing.welcome(`farm${i}`, "203.0.113.7", DAY).granted, 3);
  assert.throws(() => billing.welcome("farm20", "203.0.113.7", DAY), (e) => e.httpStatus === 429);
  assert.equal(ledger.answersLeft("farm20"), 0); // refused before any credit
  assert.equal(billing.welcome("other", "203.0.113.8", DAY).granted, 3); // another address is fine
  assert.equal(billing.welcome("farm20", "203.0.113.7", DAY + 86_400_000).granted, 3);
});

test("worst case: unspent starter answers can't be cashed out", async () => {
  billing.welcome("cash1", "198.51.100.3", DAY);
  await assert.rejects(() => billing.cashOut("cash1"), /starter answers can't be refunded/);
  assert.equal(ledger.answersLeft("cash1"), 3);
});

test("worst case: a bad user id is refused", () => {
  assert.throws(() => billing.welcome("", "198.51.100.4", DAY), (e) => e.httpStatus === 400);
  assert.throws(() => billing.welcome("x".repeat(101), "198.51.100.4", DAY), (e) => e.httpStatus === 400);
});
