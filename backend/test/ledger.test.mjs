// The storage truths behind the invisible-payment promise: a consumer who just "asks
// questions" must be impossible to double-charge, impossible to over-debit, and every
// state change must be atomic. Real SQLite in a temp file — no test doubles.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.ARAKNET_DB = join(mkdtempSync(join(tmpdir(), "araknet-ledger-")), "test.db");
const ledger = await import("../src/ledger.js");

const row = (over = {}) => ({
  userId: "u1", sessionId: "s1", messageN: 1, role: "answer",
  paymentHash: "0x" + "ab".repeat(32), invoice: "fibt1...", preimage: "0x" + "cd".repeat(32),
  amountShannons: "10000000", qaSha256: "deadbeef", answer: "42", ...over,
});

test("best case: charge lifecycle — insert, settle, debit exactly one answer", () => {
  ledger.creditAnswers("u1", 2);
  assert.equal(ledger.answersLeft("u1"), 2);
  assert.equal(ledger.insertPending(row()), true);
  assert.equal(ledger.getRow("s1", 1, "answer").status, "PENDING");
  ledger.settleAnswer("s1", 1, "u1", { status: "Success" });
  assert.equal(ledger.getRow("s1", 1, "answer").status, "SETTLED");
  assert.equal(ledger.answersLeft("u1"), 1); // exactly one debit
  assert.equal(ledger.settledTotal("answer"), 10000000n);
});

test("worst case: the same (session, message) can never charge twice — PK, not code", () => {
  assert.equal(ledger.insertPending(row({ paymentHash: "0x" + "11".repeat(32) })), false);
  // the stored answer survives for idempotent replay
  assert.equal(ledger.getRow("s1", 1, "answer").answer, "42");
});

test("worst case: one payment hash can never be recorded twice (UNIQUE)", () => {
  assert.equal(ledger.insertPending(row({ sessionId: "sX", paymentHash: "0x" + "ab".repeat(32) })), false);
});

test("best case: answer and commission coexist on one message (distinct roles)", () => {
  assert.equal(
    ledger.insertPending(row({ role: "commission", paymentHash: "0x" + "22".repeat(32), amountShannons: "1000000" })),
    true,
  );
});

test("worst case: settling with zero balance throws AND rolls back — never paid-but-unrecorded", () => {
  ledger.insertPending(row({ userId: "broke", sessionId: "s2", paymentHash: "0x" + "33".repeat(32) }));
  assert.throws(() => ledger.settleAnswer("s2", 1, "broke", { status: "Success" }));
  // atomicity: the SETTLED mark must have rolled back with the failed debit
  assert.equal(ledger.getRow("s2", 1, "answer").status, "PENDING");
  assert.equal(ledger.answersLeft("broke"), 0); // and never negative
});

test("worst case: retry mints a fresh hash — a Failed hash is never re-sent", () => {
  ledger.insertPending(row({ sessionId: "s3", paymentHash: "0x" + "44".repeat(32) }));
  ledger.markTerminal("s3", 1, "answer", "FAILED", { status: "Failed" });
  ledger.retryWith("s3", 1, "answer", { paymentHash: "0x" + "55".repeat(32), invoice: "fibt1new", preimage: "0x" + "66".repeat(32) });
  const r = ledger.getRow("s3", 1, "answer");
  assert.equal(r.status, "PENDING");
  assert.equal(r.payment_hash, "0x" + "55".repeat(32));
  assert.equal(r.result_json, null); // stale terminal result cleared
});

test("worst case: unknown user — zero balance, cash-out of nothing, no crash", () => {
  assert.equal(ledger.answersLeft("nobody"), 0);
  assert.equal(ledger.zeroAnswers("nobody"), 0);
});

test("best case: totals are BigInt-exact per role and exclude failures", () => {
  ledger.insertPending(row({ sessionId: "s4", paymentHash: "0x" + "77".repeat(32), role: "smoke", amountShannons: "3" }));
  ledger.markTerminal("s4", 1, "smoke", "FAILED", {});
  assert.equal(ledger.settledTotal("smoke"), 0n); // FAILED rows never count as money moved
});

test("best case: a reply from a 3-answer model debits exactly 3", () => {
  ledger.creditAnswers("deep1", 5);
  ledger.insertPending(row({ userId: "deep1", sessionId: "d1", paymentHash: "0x" + "d1".repeat(32), amountShannons: "30000000" }));
  ledger.settleAnswer("d1", 1, "deep1", { status: "Success" }, 3);
  assert.equal(ledger.answersLeft("deep1"), 2);
});

test("worst case: a 3-answer reply with 2 left throws AND rolls back — no partial debit", () => {
  ledger.creditAnswers("deep2", 2);
  ledger.insertPending(row({ userId: "deep2", sessionId: "d2", paymentHash: "0x" + "d2".repeat(32), amountShannons: "30000000" }));
  assert.throws(() => ledger.settleAnswer("d2", 1, "deep2", { status: "Success" }, 3));
  assert.equal(ledger.getRow("d2", 1, "answer").status, "PENDING");
  assert.equal(ledger.answersLeft("deep2"), 2);
});
