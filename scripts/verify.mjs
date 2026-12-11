// Criterion 6: `node scripts/verify.mjs <receipts.json>`
// Offline, zero-trust receipt verification: for EVERY receipt, recompute
// sha256(preimage) and require it to equal payment_hash — the same hash the Fiber
// invoice was locked to on the payee node (hash_algorithm: sha256). Any mismatch,
// missing field, or malformed hex exits non-zero. No network, no app code trusted.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const path = process.argv[2];
if (!path) {
  console.error("usage: node scripts/verify.mjs <receipts.json>");
  process.exit(2);
}

const parsed = JSON.parse(readFileSync(path, "utf8"));
const receipts = Array.isArray(parsed) ? parsed : parsed.receipts;
if (!Array.isArray(receipts) || receipts.length === 0) {
  console.error("no receipts found in export");
  process.exit(2);
}

const hex = (s) => String(s ?? "").replace(/^0x/, "").toLowerCase();
let bad = 0;

for (const [i, r] of receipts.entries()) {
  const preimage = hex(r.preimage);
  const paymentHash = hex(r.payment_hash);
  const label = `#${i} ${r.session_id ?? "?"}:${r.message_n ?? "?"} (${r.role ?? "?"})`;
  if (!/^[0-9a-f]{64}$/.test(preimage) || !/^[0-9a-f]{64}$/.test(paymentHash)) {
    console.error(`FAIL ${label}: missing or malformed preimage/payment_hash`);
    bad++;
    continue;
  }
  const recomputed = createHash("sha256").update(Buffer.from(preimage, "hex")).digest("hex");
  if (recomputed !== paymentHash) {
    console.error(`FAIL ${label}: sha256(preimage) ${recomputed.slice(0, 16)}… ≠ payment_hash ${paymentHash.slice(0, 16)}…`);
    bad++;
  }
}

if (bad > 0) {
  console.error(`${bad}/${receipts.length} receipts FAILED verification`);
  process.exit(1);
}
console.log(`OK: all ${receipts.length} receipts verify (sha256(preimage) == payment_hash)`);
