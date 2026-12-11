// Criterion 4: at answers_left == 0, /api/ask refuses (402) BEFORE any cost is incurred —
// no LLM call, no invoice. Independent proof: the service node's channel balance is
// unchanged by the refused request. A top-up then unblocks the same user.
import { notReady } from "../../.harness/lib/product.mjs";
import { result, PASS, FAIL, PENDING } from "../../.harness/lib/util.mjs";
import { api, NODES, channelBalances, stackUp, uid } from "./_lib.mjs";

export default async function ({ fast }) {
  const pending = notReady({ files: ["backend/src/server.js", "backend/src/billing.js"] });
  if (pending) return pending;
  if (fast) return result(PENDING, "needs running nodes + backend (slow mode)");
  if (!(await stackUp())) return result(PENDING, "backend not reachable — start the stack");

  const userId = uid(); // fresh user: zero balance by construction
  const before = await channelBalances(NODES.service);
  const refused = await api("/api/ask", {
    method: "POST",
    body: { userId, sessionId: userId, messageN: 1, question: "should be refused" },
  });
  if (refused.status !== 402) return result(FAIL, `expected 402 at zero balance, got ${refused.status}`);
  if (refused.body?.error?.class !== "refusal") return result(FAIL, `error.class is ${refused.body?.error?.class}, not "refusal"`);
  const after = await channelBalances(NODES.service);
  const delta = after.reduce((s, c) => s + c.local, 0n) - before.reduce((s, c) => s + c.local, 0n);
  if (delta !== 0n) return result(FAIL, `refused request still moved ${delta} shannons`);

  await api("/api/topup", { method: "POST", body: { userId, answers: 1 } });
  const ok = await api("/api/ask", {
    method: "POST",
    body: { userId, sessionId: userId, messageN: 2, question: "What is 2 + 2?" },
  });
  if (ok.status !== 200) return result(FAIL, `top-up did not unblock: ask returned ${ok.status}`);
  return result(PASS, "zero-balance refused with 402/refusal, zero shannons moved; top-up unblocked");
}
