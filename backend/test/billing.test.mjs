// Domain truths, no network: the consumer never sees the machinery. Refusals must fire
// BEFORE any cost (no LLM call, no invoice), receipts must be provable, and the money
// math must be exact. The best-case ask journey itself runs against real nodes in
// checks/product/01, 04, 05, 07 — these tests pin the failure edges.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.ARAKNET_DB = join(mkdtempSync(join(tmpdir(), "araknet-billing-")), "test.db");
// Point node RPC at a dead port: ANY accidental network call in these tests must explode,
// proving refusal paths cost nothing. (ECONNREFUSED, not a hang.)
process.env.FIBER_PAYMASTER_RPC = "http://127.0.0.1:1";
process.env.FIBER_SERVICE_RPC = "http://127.0.0.1:1";
process.env.FIBER_RESELLER_RPC = "http://127.0.0.1:1";

const billing = await import("../src/billing.js");
const ledger = await import("../src/ledger.js");

test("best case: receipt proof chain — sha256(preimage) is the payment hash", () => {
  const { preimage, paymentHash } = billing.mintPreimage();
  const recomputed = createHash("sha256").update(Buffer.from(preimage.slice(2), "hex")).digest("hex");
  assert.equal("0x" + recomputed, paymentHash);
  assert.notEqual(billing.mintPreimage().preimage, preimage); // never reused
});

test("worst case: zero balance refuses as 402/refusal BEFORE llm or nodes are touched", async () => {
  // nodes point at a dead port and no LLM key is loaded — reaching either would throw a
  // different error class. DomainRefusal proves the order: refuse first, cost nothing.
  await assert.rejects(
    billing.chargeForAnswer("fresh-user", "sess-z", 1, "should be refused"),
    (e) => e instanceof billing.DomainRefusal && e.httpStatus === 402 && e.httpClass === "refusal",
  );
  assert.equal(ledger.getRow("sess-z", 1, "answer"), undefined); // no row, no invoice, no hold
});

test("worst case: top-up rejects junk — 0, negatives, fractions, NaN", () => {
  for (const bad of [0, -5, 1.5, "abc", null, undefined])
    assert.throws(() => billing.topUp("u", bad), billing.DomainRefusal);
  assert.equal(ledger.answersLeft("u"), 0); // nothing credited along the way
});

test("best case: top-ups accumulate and are receipted", () => {
  const first = billing.topUp("acc", 3);
  assert.equal(first.answersLeft, 3);
  assert.equal(billing.topUp("acc", 2).answersLeft, 5);
  assert.equal(first.receipt.amountShannons, (10000000n * 3n).toString());
});

test("worst case: cash-out with nothing to refund is a clean refusal, not a payment", async () => {
  await assert.rejects(billing.cashOut("fresh-user"), billing.DomainRefusal);
});

test("best case: commission math is BigInt-exact — no float drift at any price", async () => {
  // 10% of the default 0.1 CKB price: exactly 1,000,000 shannons
  process.env.PRICE_SHANNONS = "10000000";
  const { config } = await import("../src/config.js");
  const commission = (config.priceShannons * BigInt(Math.round(config.resellerCommission * 1e6))) / 1_000_000n;
  assert.equal(commission, 1000000n);
  assert.equal(typeof commission, "bigint"); // money never passes through a float
});

test("worst case: a replayed SETTLED charge returns the stored answer, sends nothing", async () => {
  // Simulate the crash-replay path at the storage level: a settled row already exists.
  ledger.creditAnswers("replay-u", 1);
  ledger.insertPending({
    userId: "replay-u", sessionId: "replay-s", messageN: 7, role: "answer",
    paymentHash: "0x" + "aa".repeat(32), invoice: "fibt1x", preimage: "0x" + "bb".repeat(32),
    amountShannons: "10000000", qaSha256: "qa", answer: "stored answer",
  });
  ledger.settleAnswer("replay-s", 7, "replay-u", { status: "Success" });
  // chargeForAnswer must return the stored answer without touching llm or the dead nodes
  const r = await billing.chargeForAnswer("replay-u", "replay-s", 7, "same question again");
  assert.equal(r.answer, "stored answer");
  assert.equal(r.receipt.paymentHash, "0x" + "aa".repeat(32));
  assert.equal(ledger.answersLeft("replay-u"), 0); // still exactly one debit
});
