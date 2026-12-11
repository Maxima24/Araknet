// Criterion 7: cash-out returns the unused balance and the system still reconciles.
// Independent proof: after refund, the paymaster's channel position recovers the
// unspent amount (measured via list_channels, not the app's ledger).
import { notReady } from "../../.harness/lib/product.mjs";
import { result, PASS, FAIL, PENDING } from "../../.harness/lib/util.mjs";
import { api, NODES, channelBalances, stackUp, uid } from "./_lib.mjs";

export default async function ({ fast }) {
  const pending = notReady({ files: ["backend/src/server.js", "backend/src/billing.js"] });
  if (pending) return pending;
  if (fast) return result(PENDING, "needs running nodes + backend (slow mode)");
  if (!(await stackUp())) return result(PENDING, "backend not reachable — start the stack");

  const userId = uid();
  const top = await api("/api/topup", { method: "POST", body: { userId, answers: 5 } });
  if (top.status !== 200) return result(FAIL, `topup returned ${top.status}`);
  const ask = await api("/api/ask", {
    method: "POST",
    body: { userId, sessionId: userId, messageN: 1, question: "What color is the sky on a clear day?" },
  });
  if (ask.status !== 200) return result(FAIL, `ask returned ${ask.status}`);

  const before = await channelBalances(NODES.paymaster);
  const out = await api("/api/cashout", { method: "POST", body: { userId } });
  if (out.status !== 200) return result(FAIL, `cashout returned ${out.status}: ${JSON.stringify(out.body).slice(0, 150)}`);
  if (!(BigInt(out.body.refundedShannons) > 0n)) return result(FAIL, "refundedShannons not positive for 4 unused answers");

  const balance = await api(`/api/balance/${userId}`);
  if (balance.body.answersLeft !== 0) return result(FAIL, `answers_left ${balance.body.answersLeft} ≠ 0 after cashout`);
  const after = await channelBalances(NODES.paymaster);
  const delta = after.reduce((s, c) => s + c.local, 0n) - before.reduce((s, c) => s + c.local, 0n);
  if (delta < BigInt(out.body.refundedShannons))
    return result(FAIL, `paymaster channels recovered ${delta}, less than claimed refund ${out.body.refundedShannons}`);
  const rec = await api("/api/reconcile");
  if (rec.body.balanced !== true) return result(FAIL, "system does not reconcile after refund");
  return result(PASS, `refunded ${out.body.refundedShannons} shannons for 4 unused answers; node-measured; reconciled`);
}
