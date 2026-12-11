// Criterion 6: scripts/verify.mjs recomputes sha256(preimage) == payment_hash for every
// receipt in the export and exits 0; tampering any receipt makes it exit non-zero.
// No network needed — runs in fast mode once an export exists.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { notReady } from "../../.harness/lib/product.mjs";
import { result, PASS, FAIL, PENDING, ROOT } from "../../.harness/lib/util.mjs";

function run(args) {
  try {
    execFileSync("node", [join(ROOT, "scripts/verify.mjs"), ...args], { encoding: "utf8", timeout: 60000, stdio: ["ignore", "pipe", "pipe"] });
    return 0;
  } catch (e) {
    return e.status ?? 1;
  }
}

export default async function () {
  const pending = notReady({ files: ["scripts/verify.mjs"] });
  if (pending) return pending;
  const exportPath = join(ROOT, "evidence/receipts.json");
  if (!existsSync(exportPath)) return result(PENDING, "evidence/receipts.json not exported yet");

  const clean = run([exportPath]);
  if (clean !== 0) return result(FAIL, `verify.mjs exited ${clean} on the real export`);

  const receipts = JSON.parse(readFileSync(exportPath, "utf8"));
  const list = Array.isArray(receipts) ? receipts : receipts.receipts;
  if (!list?.length) return result(FAIL, "export contains zero receipts");
  const tampered = JSON.parse(JSON.stringify(receipts));
  const row = (Array.isArray(tampered) ? tampered : tampered.receipts)[0];
  const field = row.preimage ? "preimage" : "payment_hash";
  row[field] = row[field].replace(/[0-9a-f]/, (c) => (c === "0" ? "1" : "0"));
  const dir = mkdtempSync(join(tmpdir(), "araknet-verify-"));
  const tamperedPath = join(dir, "tampered.json");
  writeFileSync(tamperedPath, JSON.stringify(tampered));
  const bad = run([tamperedPath]);
  if (bad === 0) return result(FAIL, "verify.mjs accepted a tampered receipt (exit 0)");
  return result(PASS, `verify: ${list.length} receipts pass; tampered copy rejected (exit ${bad})`);
}
