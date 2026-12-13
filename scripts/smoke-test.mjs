// Criterion 2 driver: `node scripts/smoke-test.mjs burst '{"n":20}'`
// Sends n real payments paymaster → service, measures wall-clock settlement latency,
// records every payment in the ledger (role 'smoke', so reconciliation stays exact),
// writes evidence/latency.md, and prints ONE JSON object: {ok, medianMs, failures, n}.
import { writeFileSync, mkdirSync } from "node:fs";
import { config } from "../backend/src/config.js";
import * as fiber from "../backend/src/fiber.js";
import * as ledger from "../backend/src/ledger.js";
import { mintPreimage } from "../backend/src/billing.js";

const [, , command, jsonArgs] = process.argv;
if (command !== "burst") {
  console.log(JSON.stringify({ ok: false, error: `unknown command ${command}; usage: burst '{"n":20}'` }));
  process.exit(1);
}
const n = Number(JSON.parse(jsonArgs || "{}").n || 20);
const AMOUNT = config.priceShannons;
const sessionId = `smoke_${Date.now().toString(36)}`;

ledger.openLedger();
const latencies = [];
let failures = 0;

for (let i = 1; i <= n; i++) {
  const { preimage, paymentHash } = mintPreimage();
  const inv = await fiber.newInvoice(config.nodes.service, {
    amountShannons: AMOUNT,
    description: `${sessionId}:${i}:burst`,
    preimage,
  });
  ledger.insertPending({
    userId: "smoke", sessionId, messageN: i, role: "smoke",
    paymentHash, invoice: inv.invoice_address, preimage, amountShannons: AMOUNT.toString(),
  });
  const t0 = Date.now();
  let payment;
  try {
    await fiber.sendPayment(config.nodes.paymaster, inv.invoice_address);
    payment = await fiber.awaitPaymentSettled(config.nodes.paymaster, paymentHash);
  } catch (e) {
    payment = { status: "Failed", error: e.message };
  }
  const ms = Date.now() - t0;
  if (payment.status === "Success") {
    latencies.push(ms);
    ledger.markTerminal(sessionId, i, "smoke", "SETTLED", payment);
  } else {
    failures++;
    ledger.markTerminal(sessionId, i, "smoke", "FAILED", payment);
  }
}

const sorted = [...latencies].sort((a, b) => a - b);
const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? null;
const medianMs = pct(50);

const evidence = `# Settlement latency — smoke test burst

- recorded_at: ${new Date().toISOString()}
- burst n=${n} payments, paymaster → AI-service, direct private channel, CKB Pudge testnet
- amount per payment: ${AMOUNT} shannons
- median: ${medianMs} ms
- p95: ${pct(95)} ms · min: ${sorted[0] ?? "-"} ms · max: ${sorted[sorted.length - 1] ?? "-"} ms
- failures: ${failures}
- session: ${sessionId} (every payment hash is in the ledger; \`node scripts/export-receipts.mjs\` copies them to evidence/receipts.json)

Latency is wall-clock from send_payment to get_payment == Success, polled at ${config.pollIntervalMs} ms.
Reproduce: \`node scripts/smoke-test.mjs burst '{"n":${n}}'\`
`;
mkdirSync(new URL("../evidence", import.meta.url), { recursive: true });
writeFileSync(new URL("../evidence/latency.md", import.meta.url), evidence);

console.log(JSON.stringify({ ok: failures === 0, medianMs, failures, n, p95Ms: pct(95), ...(failures ? { error: `${failures}/${n} payments failed` } : {}) }));
process.exit(0);
