// Exports every settled on-channel payment (rows that carry a payment hash) to
// evidence/receipts.json for offline verification with scripts/verify.mjs.
import { writeFileSync, mkdirSync } from "node:fs";
import * as ledger from "../backend/src/ledger.js";

ledger.openLedger();
const receipts = ledger
  .receipts()
  .filter((r) => r.payment_hash && r.status === "SETTLED")
  .map(({ user_id, session_id, message_n, role, payment_hash, preimage, amount_shannons, qa_sha256, settled_at }) => ({
    user_id, session_id, message_n, role, payment_hash, preimage, amount_shannons, qa_sha256, settled_at,
  }));

mkdirSync(new URL("../evidence", import.meta.url), { recursive: true });
const out = new URL("../evidence/receipts.json", import.meta.url);
writeFileSync(out, JSON.stringify({ exported_at: new Date().toISOString(), receipts }, null, 2) + "\n");
console.log(JSON.stringify({ ok: true, count: receipts.length, path: "evidence/receipts.json" }));
