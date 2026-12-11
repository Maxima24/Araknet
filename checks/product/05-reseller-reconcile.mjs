// Criterion 5: every settled answer also settles a reseller commission, and the four-way
// reconciliation holds: user spend = service receipts + reseller receipts = channel deltas.
// Channel deltas are measured here, independently, via list_channels on the nodes.
import { notReady } from "../../.harness/lib/product.mjs";
import { result, PASS, FAIL, PENDING } from "../../.harness/lib/util.mjs";
import { api, NODES, channelBalances, stackUp, uid } from "./_lib.mjs";

export default async function ({ fast }) {
  const pending = notReady({ files: ["backend/src/server.js", "backend/src/billing.js"] });
  if (pending) return pending;
  if (fast) return result(PENDING, "needs running nodes + backend (slow mode)");
  if (!(await stackUp())) return result(PENDING, "backend not reachable — start the stack");

  const svcBefore = await channelBalances(NODES.service);
  const rslBefore = await channelBalances(NODES.reseller);
  const userId = uid();
  await api("/api/topup", { method: "POST", body: { userId, answers: 3 } });
  for (let n = 1; n <= 3; n++) {
    const r = await api("/api/ask", {
      method: "POST",
      body: { userId, sessionId: userId, messageN: n, question: `Name prime number #${n}.` },
    });
    if (r.status !== 200) return result(FAIL, `ask ${n} returned ${r.status}`);
  }
  const svcDelta = (await channelBalances(NODES.service)).reduce((s, c) => s + c.local, 0n) - svcBefore.reduce((s, c) => s + c.local, 0n);
  const rslDelta = (await channelBalances(NODES.reseller)).reduce((s, c) => s + c.local, 0n) - rslBefore.reduce((s, c) => s + c.local, 0n);
  if (rslDelta <= 0n) return result(FAIL, "reseller channel gained nothing — no commission settled");

  const rec = await api("/api/reconcile");
  if (rec.status !== 200 || rec.body.balanced !== true)
    return result(FAIL, `reconcile endpoint not balanced: ${JSON.stringify(rec.body).slice(0, 200)}`);
  const reported = BigInt(rec.body.serviceReceipts) + BigInt(rec.body.resellerReceipts);
  const measured = svcDelta + rslDelta;
  if (reported < measured) // other checks may also have spent; reported must cover our measured movement
    return result(FAIL, `reported receipts ${reported} < independently measured channel deltas ${measured}`);
  return result(PASS, `3 answers → service +${svcDelta}, reseller +${rslDelta} shannons (node-measured); reconcile balanced`);
}
