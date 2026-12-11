// The consumer-facing trust story: anyone can verify the receipts offline, and any
// tampering is caught. Runs the real scripts/verify.mjs as a judge would — by exit code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const VERIFY = new URL("../../scripts/verify.mjs", import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), "araknet-verify-"));

function run(path) {
  try {
    execFileSync("node", [VERIFY, path], { stdio: "pipe", timeout: 30000 });
    return 0;
  } catch (e) {
    return e.status ?? 1;
  }
}
function receipt(i) {
  const p = randomBytes(32);
  return {
    session_id: "t", message_n: i, role: "answer",
    preimage: "0x" + p.toString("hex"),
    payment_hash: "0x" + createHash("sha256").update(p).digest("hex"),
  };
}
const file = (name, data) => {
  const p = join(dir, name);
  writeFileSync(p, JSON.stringify(data));
  return p;
};

test("best case: a clean export verifies — exit 0", () => {
  assert.equal(run(file("good.json", { receipts: [receipt(1), receipt(2), receipt(3)] })), 0);
});

test("worst case: one flipped preimage character — exit non-zero", () => {
  const rows = [receipt(1), receipt(2)];
  rows[1].preimage = rows[1].preimage.slice(0, 10) + (rows[1].preimage[10] === "0" ? "1" : "0") + rows[1].preimage.slice(11);
  assert.notEqual(run(file("tampered-preimage.json", { receipts: rows })), 0);
});

test("worst case: a forged payment hash — exit non-zero", () => {
  const r = receipt(1);
  r.payment_hash = "0x" + "00".repeat(32);
  assert.notEqual(run(file("forged-hash.json", { receipts: [r] })), 0);
});

test("worst case: missing fields or malformed hex — exit non-zero, never a crash-pass", () => {
  assert.notEqual(run(file("missing.json", { receipts: [{ session_id: "t", message_n: 1 }] })), 0);
  assert.notEqual(run(file("short.json", { receipts: [{ preimage: "0xabc", payment_hash: "0xdef" }] })), 0);
});

test("worst case: an empty export proves nothing — exit non-zero", () => {
  assert.notEqual(run(file("empty.json", { receipts: [] })), 0);
});
