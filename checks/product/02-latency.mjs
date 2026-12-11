// Criterion 2: settlement median < 500ms over a 20-payment burst, zero failures,
// numbers recorded in evidence/latency.md. Slow mode re-runs the burst via the smoke test
// CLI and cross-checks the recorded file; fast mode validates the recorded evidence.
import { notReady, jsonCli } from "../../.harness/lib/product.mjs";
import { result, PASS, FAIL, PENDING, exists, read } from "../../.harness/lib/util.mjs";

function parseEvidence() {
  if (!exists("evidence/latency.md")) return null;
  const text = read("evidence/latency.md");
  const median = text.match(/median[^0-9]*([0-9.]+)\s*ms/i)?.[1];
  const failures = text.match(/failures?[^0-9]*([0-9]+)/i)?.[1];
  const n = text.match(/burst[^0-9]*([0-9]+)|n\s*=\s*([0-9]+)/i);
  return median ? { median: Number(median), failures: Number(failures ?? "NaN"), n: Number(n?.[1] ?? n?.[2] ?? 0) } : null;
}

export default async function ({ fast }) {
  const pending = notReady({ files: ["scripts/smoke-test.mjs"] });
  if (pending) return pending;
  const ev = parseEvidence();
  if (fast) {
    if (!ev) return result(PENDING, "evidence/latency.md not recorded yet (run the smoke test)");
    if (ev.n < 20) return result(FAIL, `evidence burst n=${ev.n} < 20`);
    if (!(ev.failures === 0)) return result(FAIL, `evidence records ${ev.failures} failures`);
    return ev.median < 500 ? result(PASS, `recorded median ${ev.median}ms over n=${ev.n}, 0 failures`) : result(FAIL, `recorded median ${ev.median}ms ≥ 500ms`);
  }
  const out = jsonCli("scripts/smoke-test.mjs", "burst", { n: 20 });
  if (!out.ok) return result(FAIL, `burst failed: ${out.error}`);
  if (out.failures > 0) return result(FAIL, `${out.failures}/20 payments failed`);
  if (out.medianMs >= 500) return result(FAIL, `live median ${out.medianMs}ms ≥ 500ms`);
  if (!ev) return result(FAIL, `live burst passed (${out.medianMs}ms) but evidence/latency.md not recorded`);
  return result(PASS, `live median ${out.medianMs}ms over 20; evidence recorded (${ev.median}ms)`);
}
