// Criterion 8: the judge's experience — README run steps exist and are honest, and the
// fresh-clone gate has been run. The heavy lift is `npm run check:fresh` (harness engine);
// this check verifies its prerequisites statically and records that it must pass at Gate 6.
import { notReady } from "../../.harness/lib/product.mjs";
import { result, PASS, FAIL, PENDING, read, exists } from "../../.harness/lib/util.mjs";

export default async function () {
  const pending = notReady({ files: ["backend/src/server.js", "README.md"] });
  if (pending) return pending;
  const readme = read("README.md");
  const missing = [];
  if (!/## (Run|Running|Quick ?start|Getting started)/i.test(readme)) missing.push("a Run/Quickstart section");
  if (!/npm (ci|install)/.test(readme)) missing.push("an install command");
  if (!/fnn|fiber/i.test(readme)) missing.push("node setup steps (fnn)");
  if (!/REAL|SIMULATED/i.test(readme)) missing.push("the REAL vs SIMULATED table");
  if (missing.length) return result(PENDING, `README still needs: ${missing.join(", ")}`);
  if (!exists("evidence/fresh-clone.md"))
    return result(PENDING, "run `npm run check:fresh` and record the output in evidence/fresh-clone.md (Gate 6)");
  const ev = read("evidence/fresh-clone.md");
  if (!/PASS/i.test(ev) || /FAIL/i.test(ev)) return result(FAIL, "evidence/fresh-clone.md records a failing fresh-clone run");
  return result(PASS, "README run steps complete; fresh-clone run recorded passing");
}
