// Criterion 3: kill the backend between ledger-write and settlement confirmation, restart,
// and prove zero duplicate charges — from the payee node's invoice state and the channel
// balance delta, never from the app's own ledger. The failure-lab CLI performs the kill/restart
// and reports; this check independently re-verifies its claims against the node.
import { notReady, jsonCli } from "../../.harness/lib/product.mjs";
import { result, PASS, FAIL, PENDING } from "../../.harness/lib/util.mjs";
import { rpc, NODES, channelBalances, stackUp } from "./_lib.mjs";

export default async function ({ fast }) {
  const pending = notReady({ files: ["scripts/failure-lab.mjs", "backend/src/server.js"] });
  if (pending) return pending;
  if (fast) return result(PENDING, "needs running nodes + kill/restart cycle (slow mode)");
  if (!(await stackUp())) return result(PENDING, "backend not reachable — start the stack");

  const before = await channelBalances(NODES.service);
  const out = jsonCli("scripts/failure-lab.mjs", "kill-restart", {});
  if (!out.ok) return result(FAIL, `failure lab: ${out.error}`);

  // Independent re-verification: exactly one Paid invoice for the targeted (session,message),
  // and the service channel gained exactly one answer-price.
  const inv = await rpc(NODES.service, "get_invoice", [{ payment_hash: out.paymentHash }]);
  if (inv.status !== "Paid") return result(FAIL, `node says invoice ${inv.status}, not Paid`);
  const after = await channelBalances(NODES.service);
  const delta = after.reduce((s, c) => s + c.local, 0n) - before.reduce((s, c) => s + c.local, 0n);
  const price = BigInt(out.priceShannons);
  if (delta !== price)
    return result(FAIL, `channel delta ${delta} shannons ≠ one price ${price} — duplicate or missing charge`);
  return result(PASS, `kill/restart: one Paid invoice, channel delta exactly one price (${price} shannons)`);
}
