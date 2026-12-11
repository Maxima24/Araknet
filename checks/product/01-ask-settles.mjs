// Criterion 1: POST /api/ask returns a real LLM answer AND a settled payment whose invoice
// (read from the payee NODE, not the app) carries sha256(question+answer).
import { notReady } from "../../.harness/lib/product.mjs";
import { result, PASS, FAIL, PENDING } from "../../.harness/lib/util.mjs";
import { api, rpc, NODES, sha256hex, stackUp, uid } from "./_lib.mjs";

export default async function ({ fast }) {
  const pending = notReady({ files: ["backend/src/server.js", "backend/src/billing.js"] });
  if (pending) return pending;
  if (fast) return result(PENDING, "needs running nodes + backend (slow mode)");
  if (!(await stackUp())) return result(PENDING, "backend not reachable at /api/health — start the stack");

  const userId = uid();
  await api("/api/topup", { method: "POST", body: { userId, answers: 2 } });
  const question = `What is 17 + 25? (check ${userId})`;
  const ask = await api("/api/ask", {
    method: "POST",
    body: { userId, sessionId: userId, messageN: 1, question },
  });
  if (ask.status !== 200) return result(FAIL, `/api/ask returned ${ask.status}: ${JSON.stringify(ask.body).slice(0, 200)}`);
  const { answer, receipt } = ask.body;
  if (!answer || answer.length < 2) return result(FAIL, "no answer text returned");
  if (!/42/.test(answer)) return result(FAIL, `answer does not contain 42 — not a real LLM answer? got: ${answer.slice(0, 120)}`);

  // Independent verification on the payee node:
  const invoice = await rpc(NODES.service, "get_invoice", [{ payment_hash: receipt.paymentHash }]);
  if (invoice.status !== "Paid") return result(FAIL, `payee node says invoice status ${invoice.status}, not Paid`);
  const description = invoice.invoice?.data?.attrs?.find?.((a) => a.Description)?.Description ?? JSON.stringify(invoice);
  const qa = sha256hex(question + answer);
  if (!description.includes(qa)) return result(FAIL, `invoice description lacks sha256(q+a) ${qa.slice(0, 16)}…`);
  return result(PASS, `answer delivered; node-verified Paid; description carries qa hash ${qa.slice(0, 16)}…`);
}
