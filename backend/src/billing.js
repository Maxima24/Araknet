// The domain core: the ONLY module where money moves. Hold-and-release lives here.
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { config } from "./config.js";
import * as fiber from "./fiber.js";
import * as ledger from "./ledger.js";
import * as llm from "./llm.js";
import * as reader from "./reader.js";

export class DomainRefusal extends Error {
  httpClass = "refusal";
  httpStatus = 402;
  constructor(message, details) {
    super(message);
    if (details) this.details = details; // e.g. {need, have} in answers
  }
}
export class SettlementFailure extends Error {
  httpClass = "settlement";
  httpStatus = 502;
}

const PRICE = config.priceShannons; // one answer
const RATE_MILLIONTHS = BigInt(Math.round(config.resellerCommission * 1e6));
const COMMISSION = (PRICE * RATE_MILLIONTHS) / 1_000_000n;
// A reply from a model priced at N answers is one payment of N × PRICE; the row's amount is
// the record of how many answers it used, so crash recovery debits exactly that.
const answersIn = (row) => Math.max(1, Number(BigInt(row.amount_shannons) / PRICE));
const PAYEE = { answer: config.nodes.service, commission: config.nodes.reseller, refund: config.nodes.paymaster };
const PAYER = { answer: config.nodes.paymaster, commission: config.nodes.paymaster, refund: config.nodes.service };
const sha256hex = (s) => createHash("sha256").update(s).digest("hex");

export function mintPreimage() {
  const bytes = randomBytes(32);
  return { preimage: "0x" + bytes.toString("hex"), paymentHash: "0x" + createHash("sha256").update(bytes).digest("hex") };
}

async function settleRow(row) {
  // Drive one PENDING row to terminal. Safe after a crash: if the payment was never
  // sent, send it now; if it was, poll the payer node for the truth (#1742-safe).
  let payment;
  try {
    payment = await fiber.getPayment(PAYER[row.role], row.payment_hash);
  } catch (e) {
    if (!/not ?found/i.test(e.message)) throw e;
    payment = null; // crash landed before send_payment — first send happens now
  }
  if (!payment) await fiber.sendPayment(PAYER[row.role], row.invoice);
  payment = await fiber.awaitPaymentSettled(PAYER[row.role], row.payment_hash);
  if (payment.status !== "Success") {
    ledger.markTerminal(row.session_id, row.message_n, row.role, "FAILED", payment);
    return payment;
  }
  if (row.role === "answer") {
    ledger.settleAnswer(row.session_id, row.message_n, row.user_id, payment, answersIn(row));
    await payCommission(row.user_id, row.session_id, row.message_n).catch(() => {}); // reconciler re-fires
  } else {
    ledger.markTerminal(row.session_id, row.message_n, row.role, "SETTLED", payment);
    if (row.role === "refund") ledger.zeroAnswers(row.user_id);
  }
  return payment;
}

// Mint a fresh invoice into the row (new or retry) and settle it. One retry max (§3.2).
async function payRole({ userId, sessionId, messageN, role, amount, description, qaSha256, answer }) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { preimage, paymentHash } = mintPreimage();
    const inv = await fiber.newInvoice(PAYEE[role], { amountShannons: amount, description, preimage });
    const fields = { paymentHash, invoice: inv.invoice_address, preimage };
    if (attempt === 0 && !ledger.insertPending({ userId, sessionId, messageN, role, ...fields, amountShannons: amount.toString(), qaSha256, answer }))
      return ledger.getRow(sessionId, messageN, role); // already charged — idempotent replay
    if (attempt > 0) ledger.retryWith(sessionId, messageN, role, fields);
    const payment = await settleRow(ledger.getRow(sessionId, messageN, role));
    if (payment.status === "Success") return ledger.getRow(sessionId, messageN, role);
  }
  throw new SettlementFailure(`${role} payment failed twice for ${sessionId}:${messageN}`);
}

const reply = (row, answersLeft, latencyMs) => ({
  answer: row.answer,
  answersLeft,
  answersUsed: answersIn(row),
  receipt: { paymentHash: row.payment_hash, amountShannons: row.amount_shannons, latencyMs, qaSha256: row.qa_sha256 },
});

// pageUrl (optional): "ask about this page" — the page is read on the server and given to
// the model with the question; the page's address is bound into the receipt's question hash.
export async function chargeForAnswer(userId, sessionId, messageN, question, model, pageUrl) {
  if (model && !llm.hasModel(model))
    throw new DomainRefusal(`model "${model}" is not available`); // before any cost
  const existing = ledger.getRow(sessionId, messageN, "answer");
  if (existing?.status === "SETTLED") return reply(existing, ledger.answersLeft(userId), 0);
  if (existing?.status === "PENDING") {
    await settleRow(existing);
    const row = ledger.getRow(sessionId, messageN, "answer");
    if (row.status === "SETTLED") return reply(row, ledger.answersLeft(userId), 0);
    throw new SettlementFailure(`payment for ${sessionId}:${messageN} failed`);
  }
  const cost = existing ? answersIn(existing) : (llm.priceOf(model) ?? 1);
  const have = ledger.answersLeft(userId);
  if (!existing && have < cost) // before any LLM or invoice cost
    throw new DomainRefusal(
      have <= 0 ? "no answers left — top up first" : `this model uses ${cost} answers and ${have} are left`,
      { need: cost, have },
    );
  const amount = existing ? BigInt(existing.amount_shannons) : PRICE * BigInt(cost);
  // After the balance gate, before the model: a page that can't be read refuses at no cost.
  const page = !existing?.answer && pageUrl ? await reader.readForQuestion(pageUrl) : null;
  const asked = page ? `${question}\n\npage: ${page.url}` : question;
  const answer = existing?.answer ?? (await llm.answer(question, model, { page })); // produce, then HOLD until settled
  const qaSha256 = existing?.qa_sha256 ?? sha256hex(asked + answer);
  const t0 = Date.now();
  if (existing) {
    // prior attempt FAILED — mint fresh invoice into the same row
    const { preimage, paymentHash } = mintPreimage();
    const inv = await fiber.newInvoice(PAYEE.answer, { amountShannons: amount, description: `${sessionId}:${messageN}:${qaSha256}`, preimage });
    ledger.retryWith(sessionId, messageN, "answer", { paymentHash, invoice: inv.invoice_address, preimage });
    const payment = await settleRow(ledger.getRow(sessionId, messageN, "answer"));
    if (payment.status !== "Success") throw new SettlementFailure(`payment failed again for ${sessionId}:${messageN}`);
  } else {
    await payRole({ userId, sessionId, messageN, role: "answer", amount, description: `${sessionId}:${messageN}:${qaSha256}`, qaSha256, answer });
  }
  return reply(ledger.getRow(sessionId, messageN, "answer"), ledger.answersLeft(userId), Date.now() - t0);
}

export async function payCommission(userId, sessionId, messageN) {
  if (!config.resellerEnabled || COMMISSION <= 0n) return null;
  if (ledger.getRow(sessionId, messageN, "commission")) return null;
  const answerRow = ledger.getRow(sessionId, messageN, "answer");
  const amount = ((answerRow ? BigInt(answerRow.amount_shannons) : PRICE) * RATE_MILLIONTHS) / 1_000_000n;
  return payRole({ userId, sessionId, messageN, role: "commission", amount, description: `commission:${sessionId}:${messageN}` });
}

// Receipts with the number of answers each row stands for (a 3-answer reply says 3), so
// screens never have to guess it from amounts.
export const receiptsWithAnswers = (userId) =>
  ledger.receipts(userId).map((r) => ({ ...r, answers: Number(BigInt(r.amount_shannons) / PRICE) }));

export function topUp(userId, answers) {
  const n = Number(answers);
  if (!Number.isInteger(n) || n <= 0) throw new DomainRefusal("answers must be a positive integer");
  const answersLeft = ledger.creditAnswers(userId, n);
  const amount = (PRICE * BigInt(n)).toString();
  const messageN = Date.now();
  ledger.insertPending({ userId, sessionId: userId, messageN, role: "topup", paymentHash: null, invoice: null, preimage: null, amountShannons: amount });
  ledger.markTerminal(userId, messageN, "topup", "SETTLED", { answers: n });
  return { answersLeft, receipt: { amountShannons: amount, answers: n } };
}

export async function cashOut(userId) {
  const unused = ledger.answersLeft(userId);
  if (unused <= 0) throw new DomainRefusal("nothing to refund");
  const amount = PRICE * BigInt(unused);
  const row = await payRole({ userId, sessionId: userId, messageN: Date.now(), role: "refund", amount, description: `refund:${userId}:${unused} answers` });
  return { refundedShannons: amount.toString(), receipt: { paymentHash: row.payment_hash, amountShannons: row.amount_shannons } };
}

export let reconcilerClean = false;
export async function runReconciler() {
  for (const row of ledger.pendingRows()) await settleRow(row).catch(() => {});
  for (const a of ledger.settledAnswersMissingCommission()) await payCommission(a.user_id, a.session_id, a.message_n).catch(() => {});
  reconcilerClean = ledger.pendingRows().length === 0;
  return reconcilerClean;
}

// A channel's money stays in the books after a cooperative close: the node keeps the final
// balances, and the closing transaction paid exactly those out on chain. Force-closed or
// aborted channels are left out on purpose, so they show up as unbalanced, not hidden.
const counts = (c) =>
  ["ChannelReady", "ShuttingDown"].includes(c.state?.state_name) ||
  (c.state?.state_name === "Closed" && String(c.state.state_flags ?? "").split(/[\s|,]+/).includes("COOPERATIVE"));

async function channelSum(node) {
  const { channels = [] } = await fiber.listChannels(node, { include_closed: true });
  return channels.filter(counts).reduce((s, c) => s + BigInt(c.local_balance), 0n);
}

export async function reconcile() {
  const [answers, commissions, refunds, smoke] = ["answer", "commission", "refund", "smoke"].map(ledger.settledTotal);
  const [pm, svc, rsl] = await Promise.all([config.nodes.paymaster, config.nodes.service, config.nodes.reseller].map(channelSum));
  let baseline = null;
  try { baseline = JSON.parse(readFileSync(new URL("../../infra/channel-baseline.json", import.meta.url), "utf8")); } catch {}
  const deltas = baseline && {
    paymaster: pm - BigInt(baseline.paymaster),
    service: svc - BigInt(baseline.service),
    reseller: rsl - BigInt(baseline.reseller),
  };
  const balanced = !!deltas &&
    deltas.service === answers + smoke - refunds &&
    deltas.reseller === commissions &&
    deltas.paymaster === refunds - answers - smoke - commissions;
  return {
    userSpend: answers.toString(),
    serviceReceipts: answers.toString(),
    resellerReceipts: commissions.toString(),
    refunds: refunds.toString(),
    smokeTestSpend: smoke.toString(),
    channelDeltas: deltas ? Object.fromEntries(Object.entries(deltas).map(([k, v]) => [k, v.toString()])) : null,
    balanced,
  };
}
