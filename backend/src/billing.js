// The domain core: the ONLY module where money moves. Hold-and-release lives here.
import { createHash, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { config, SHANNONS_PER_CKB } from "./config.js";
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
  // Money to and from outside wallets and resellers has its own rules (never re-sent blindly).
  if (row.role === "wallet_in") return pollWalletIn(row);
  if (row.role === "wallet_out") return settleWalletOut(row);
  if (row.role === "commission_ext") return settleCommissionOutside(row);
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
  if (ledger.getRow(sessionId, messageN, "commission") || ledger.getRow(sessionId, messageN, "commission_ext")) return null;
  const answerRow = ledger.getRow(sessionId, messageN, "answer");
  const amount = ((answerRow ? BigInt(answerRow.amount_shannons) : PRICE) * RATE_MILLIONTHS) / 1_000_000n;
  // A user who came through an outside reseller (before this answer) earns that reseller the
  // commission; deciding by the answer's time gives the same answer on every retry.
  const ref = ledger.getReferral(userId);
  if (ref && (!answerRow || ref.created_at <= answerRow.created_at))
    return payCommissionOutside({ userId, sessionId, messageN, pubkey: ref.pubkey, amount });
  return payRole({ userId, sessionId, messageN, role: "commission", amount, description: `commission:${sessionId}:${messageN}` });
}

// Receipts with the number of answers each row stands for (a 3-answer reply says 3), so
// screens never have to guess it from amounts.
export const receiptsWithAnswers = (userId) =>
  ledger.receipts(userId).map((r) => ({
    ...r,
    // A preimage is the proof of payment: shown only once its payment settled, never while
    // an invoice can still be paid.
    preimage: r.status === "SETTLED" ? r.preimage : null,
    answers: Number(BigInt(r.amount_shannons) / PRICE),
    welcome: isWelcomeRow(r),
  }));

// Starter answers (Amendment 3): a brand-new visitor gets WELCOME_ANSWERS once, paid for by the
// operator like any answer. "Once per user" is the ledger's primary key (session = the user,
// message 0, role topup); fresh user ids are limited per network address and per day.
export const WELCOME_ANSWERS = 3;
const WELCOME_PER_ADDRESS_PER_DAY = 20; // carrier NAT puts many phones behind one address
const WELCOME_PER_DAY = 500;
const welcomeByAddress = new Map();
let welcomeDay = { day: "", total: 0 };
const isWelcomeRow = (r) => r.role === "topup" && Number(r.message_n) === 0;

export function welcome(userId, address = "unknown", now = Date.now()) {
  if (typeof userId !== "string" || !userId || userId.length > 100)
    throw Object.assign(new Error("userId required"), { httpStatus: 400, httpClass: "refusal" });
  // Only someone who has never had a balance or a payment is new.
  if (ledger.receipts(userId).length > 0 || ledger.answersLeft(userId) > 0)
    return { granted: 0, answersLeft: ledger.answersLeft(userId) };
  const day = new Date(now).toISOString().slice(0, 10);
  if (welcomeDay.day !== day) {
    welcomeDay = { day, total: 0 };
    welcomeByAddress.clear();
  }
  const fromHere = welcomeByAddress.get(address) ?? 0;
  if (welcomeDay.total >= WELCOME_PER_DAY || fromHere >= WELCOME_PER_ADDRESS_PER_DAY)
    throw Object.assign(new Error("starter answers are used up for today — top up to keep asking"), {
      httpStatus: 429,
      httpClass: "refusal",
    });
  const amount = (PRICE * BigInt(WELCOME_ANSWERS)).toString();
  const fresh = ledger.insertPending({
    userId, sessionId: userId, messageN: 0, role: "topup",
    paymentHash: null, invoice: null, preimage: null, amountShannons: amount,
  });
  if (!fresh) return { granted: 0, answersLeft: ledger.answersLeft(userId) }; // a racing twin won
  ledger.markTerminal(userId, 0, "topup", "SETTLED", { answers: WELCOME_ANSWERS, welcome: true });
  welcomeDay.total += 1;
  welcomeByAddress.set(address, fromHere + 1);
  return { granted: WELCOME_ANSWERS, answersLeft: ledger.creditAnswers(userId, WELCOME_ANSWERS) };
}

// Starter answers are spent first and are never paid out as a refund. A refund zeroes the
// balance, so after one there are none left to protect.
function starterUnspent(userId) {
  const rows = ledger.receipts(userId);
  if (!rows.some(isWelcomeRow)) return 0;
  if (rows.some((r) => r.role === "refund" && r.status === "SETTLED")) return 0;
  const spent = rows.filter((r) => r.role === "answer" && r.status === "SETTLED").reduce((s, r) => s + answersIn(r), 0);
  return Math.max(0, WELCOME_ANSWERS - spent);
}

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

export async function cashOut(userId, invoice) {
  if (invoice !== undefined && invoice !== null && invoice !== "") return cashOutToWallet(userId, invoice);
  const unused = ledger.answersLeft(userId);
  if (unused <= 0) throw new DomainRefusal("nothing to refund");
  const refundable = unused - Math.min(unused, starterUnspent(userId));
  if (refundable <= 0) throw new DomainRefusal("starter answers can't be refunded");
  const amount = PRICE * BigInt(refundable);
  const row = await payRole({ userId, sessionId: userId, messageN: Date.now(), role: "refund", amount, description: `refund:${userId}:${refundable} answers` });
  return { refundedShannons: amount.toString(), receipt: { paymentHash: row.payment_hash, amountShannons: row.amount_shannons } };
}

export let reconcilerClean = false;
// A wallet invoice still waiting for its payer is not stuck work: it is left out of "clean".
const stuck = (rows) => rows.filter((r) => r.role !== "wallet_in");
export async function runReconciler() {
  for (const row of ledger.pendingRows()) await settleRow(row).catch(() => {});
  for (const a of ledger.settledAnswersMissingCommission()) await payCommission(a.user_id, a.session_id, a.message_n).catch(() => {});
  reconcilerClean = stuck(ledger.pendingRows()).length === 0;
  return reconcilerClean;
}

// A channel's money stays in the books after a cooperative close: the node keeps the final
// balances, and the closing transaction paid exactly those out on chain. Force-closed or
// aborted channels are left out on purpose, so they show up as unbalanced, not hidden.
const counts = (c) =>
  ["ChannelReady", "ShuttingDown"].includes(c.state?.state_name) ||
  (c.state?.state_name === "Closed" && String(c.state.state_flags ?? "").split(/[\s|,]+/).includes("COOPERATIVE"));

// Our three nodes' identity keys: a channel to one of them is internal, any other is outside.
const NODE_ROLES = ["paymaster", "service", "reseller"];
const bare = (k) => String(k ?? "").replace(/^0x/, "").toLowerCase();
let ourKeys = null;
async function ourPubkeys() {
  if (ourKeys) return ourKeys;
  const infos = await Promise.all(NODE_ROLES.map((r) => fiber.nodeInfo(config.nodes[r])));
  ourKeys = { set: new Set(infos.map((i) => bare(i.pubkey))), byRole: Object.fromEntries(NODE_ROLES.map((r, i) => [r, bare(infos[i].pubkey)])) };
  return ourKeys;
}

// Internal channels carry the original books; outside channels are measured against the
// opening balances recorded in external_channels.
async function channelSums(node, keys) {
  const { channels = [] } = await fiber.listChannels(node, { include_closed: true });
  let internal = 0n;
  const outside = [];
  for (const c of channels) {
    if (keys.set.has(bare(c.pubkey))) {
      if (counts(c)) internal += BigInt(c.local_balance);
    } else outside.push(c);
  }
  return { internal, outside };
}

const PRE_READY = new Set(["NegotiatingFunding", "CollaboratingFundingTx", "SigningCommitment", "AwaitingTxSignatures", "AwaitingChannelReady"]);

// Record each outside channel's opening balance. Run every few seconds: opening a channel
// takes minutes of confirmations, and no payment can cross it before it is ready, so the last
// reading taken before ready is its exact opening balance.
export async function watchExternalChannels() {
  const keys = await ourPubkeys();
  for (const role of NODE_ROLES) {
    const { outside } = await channelSums(config.nodes[role], keys);
    for (const c of outside) {
      const state = c.state?.state_name;
      if (state === "Closed" && !counts(c)) continue; // never opened, or force-closed: no balance to measure
      ledger.noteExternalChannel({
        channelId: c.channel_id, node: role, peerPubkey: bare(c.pubkey), local: BigInt(c.local_balance), ready: !PRE_READY.has(state),
      });
    }
  }
}

// Public, read-only status for the status panel (Amendment 3): are the nodes up, how many
// channels are ready, how fast recent answers settled, and do the books balance. Cached for a
// few seconds so a page polling it can't load the nodes.
let statusCache = { at: 0, value: null };
export async function status(now = Date.now()) {
  if (statusCache.value && now - statusCache.at < 5000) return statusCache.value;
  await ourPubkeys().catch(() => null); // tells our own channels from outside ones
  const nodes = await Promise.all(
    ["paymaster", "service", "reseller"].map(async (role) => {
      try {
        const [info, { channels = [] }] = await Promise.all([
          fiber.nodeInfo(config.nodes[role]),
          fiber.listChannels(config.nodes[role]),
        ]);
        const ready = channels.filter((c) => c.state?.state_name === "ChannelReady");
        const outside = ourKeys ? ready.filter((c) => !ourKeys.set.has(bare(c.pubkey))).length : 0;
        return { role, online: true, name: info?.node_name || null, pubkey: info?.pubkey ?? null, channelsReady: ready.length, outsideChannels: outside };
      } catch {
        return { role, online: false, name: null, pubkey: null, channelsReady: 0, outsideChannels: 0 };
      }
    }),
  );
  // Outside resellers: name, node key, whether their node is connected to ours and has a
  // ready channel. Never their network address.
  let resellers = [];
  try {
    const [{ peers = [] }, { channels = [] }] = await Promise.all([
      fiber.listPeers(config.nodes.paymaster),
      fiber.listChannels(config.nodes.paymaster),
    ]);
    const connected = new Set(peers.map((x) => bare(x.pubkey)));
    resellers = outsideResellers().map((r) => ({
      name: r.name,
      pubkey: r.pubkey,
      online: connected.has(r.pubkey),
      channelReady: channels.some((c) => bare(c.pubkey) === r.pubkey && c.state?.state_name === "ChannelReady"),
    }));
  } catch {
    resellers = outsideResellers().map((r) => ({ name: r.name, pubkey: r.pubkey, online: false, channelReady: false }));
  }
  let booksBalanced = null;
  try {
    booksBalanced = (await reconcile()).balanced;
    // A payment caught halfway (the node has moved the money, the ledger row isn't marked yet)
    // reads as a mismatch for a moment: look once more before the public page says so.
    if (!booksBalanced) {
      await fiber.sleep(1500);
      booksBalanced = (await reconcile()).balanced;
    }
  } catch {
    /* a node is down: the panel says the books can't be checked right now */
  }
  const recent = ledger.recentSettled("answer", 50);
  const times = recent.map((r) => r.settled_at - r.created_at).filter((ms) => ms >= 0).sort((a, b) => a - b);
  const value = {
    nodes,
    outsideResellers: resellers,
    booksBalanced,
    answers: {
      settled: ledger.countSettled("answer"),
      lastSettledAt: recent[0]?.settled_at ?? null,
      lastSettleMs: recent[0] ? recent[0].settled_at - recent[0].created_at : null,
      medianSettleMs: times.length ? times[Math.floor(times.length / 2)] : null,
      sample: times.length,
    },
    checkedAt: now,
  };
  statusCache = { at: now, value };
  return value;
}

const feeOf = (r) => {
  try {
    return BigInt(JSON.parse(r.result_json ?? "null")?.fee ?? 0);
  } catch {
    return 0n;
  }
};

export async function reconcile() {
  const [answers, commissions, refunds, smoke] = ["answer", "commission", "refund", "smoke"].map(ledger.settledTotal);
  const keys = await ourPubkeys();
  await watchExternalChannels();
  const sums = await Promise.all(NODE_ROLES.map((r) => channelSums(config.nodes[r], keys)));
  const [pm, svc, rsl] = sums.map((x) => x.internal);
  let baseline = null;
  try { baseline = JSON.parse(readFileSync(config.baselinePath, "utf8")); } catch {}
  const deltas = baseline && {
    paymaster: pm - BigInt(baseline.paymaster),
    service: svc - BigInt(baseline.service),
    reseller: rsl - BigInt(baseline.reseller),
  };
  const balancedInternal = !!deltas &&
    deltas.service === answers + smoke - refunds &&
    deltas.reseller === commissions &&
    deltas.paymaster === refunds - answers - smoke - commissions;

  // Outside money (Amendment 3): it all enters and leaves through the paymaster's outside
  // channels, so their change since opening must equal wallet top-ups − payouts − outside
  // commissions − routing fees. The other two nodes should have no outside money at all.
  const [walletIn, walletOut, commissionsOutside] = ["wallet_in", "wallet_out", "commission_ext"].map(ledger.settledTotal);
  const feesPaid = ["wallet_out", "commission_ext"].flatMap(ledger.settledRows).reduce((t, r) => t + feeOf(r), 0n);
  const opening = new Map(ledger.externalChannels().map((c) => [c.channel_id, c]));
  const external = {};
  NODE_ROLES.forEach((role, i) => {
    const measured = sums[i].outside.filter(counts);
    const delta = measured.reduce((t, c) => t + BigInt(c.local_balance) - BigInt(opening.get(c.channel_id)?.opening_local ?? c.local_balance), 0n);
    const expected = role === "paymaster" ? walletIn - walletOut - commissionsOutside - feesPaid : 0n;
    external[role] = { channels: measured.length, delta: delta.toString(), expected: expected.toString() };
  });
  const balancedExternal = NODE_ROLES.every((r) => external[r].delta === external[r].expected);
  const balanced = balancedInternal && balancedExternal;
  return {
    userSpend: answers.toString(),
    serviceReceipts: answers.toString(),
    resellerReceipts: commissions.toString(),
    refunds: refunds.toString(),
    smokeTestSpend: smoke.toString(),
    channelDeltas: deltas ? Object.fromEntries(Object.entries(deltas).map(([k, v]) => [k, v.toString()])) : null,
    balancedInternal,
    outside: {
      walletIn: walletIn.toString(),
      walletOut: walletOut.toString(),
      commissionsOutside: commissionsOutside.toString(),
      feesPaid: feesPaid.toString(),
      channels: external,
      lateChannels: ledger.externalChannels().filter((c) => c.late).length,
      balanced: balancedExternal,
    },
    balanced,
  };
}

// ---------------------------------------------------------------------------------------
// Ways into CKB (Amendment 3). Three optional doors for people who already use Fiber; the
// consumer path above never needs any of them.
// ---------------------------------------------------------------------------------------
const badRequest = (message) => Object.assign(new Error(message), { httpStatus: 400, httpClass: "refusal" });
const tooMany = (message, details) => Object.assign(new Error(message), { httpStatus: 429, httpClass: "refusal", details });
function checkUser(userId) {
  if (typeof userId !== "string" || !userId || userId.length > 100) throw badRequest("userId required");
}
let seq = 0;
const nextMessageN = () => Date.now() * 1000 + (seq = (seq + 1) % 1000); // unique per row, ordered by time
const rowKey = (r) => `${r.session_id}:${r.message_n}:${r.role}`;
const inFlight = new Set(); // rows this process is paying right now; the watcher leaves them alone

// --- 1. Pay with your own Fiber wallet -------------------------------------------------
export const WALLET_MAX_ANSWERS = 500;
const WALLET_INVOICE_SECS = 900;

export async function walletInvoice(userId, answers) {
  checkUser(userId);
  const n = Number(answers);
  if (!Number.isInteger(n) || n < 1 || n > WALLET_MAX_ANSWERS)
    throw new DomainRefusal(`answers must be a whole number from 1 to ${WALLET_MAX_ANSWERS}`);
  const amount = PRICE * BigInt(n);
  const { preimage, paymentHash } = mintPreimage();
  const inv = await fiber.newInvoice(config.nodes.paymaster, {
    amountShannons: amount, description: `Araknet: ${n} answers`, preimage, expirySecs: WALLET_INVOICE_SECS,
  });
  ledger.insertPending({
    userId, sessionId: userId, messageN: nextMessageN(), role: "wallet_in",
    paymentHash, invoice: inv.invoice_address, preimage, amountShannons: amount.toString(),
  });
  const keys = await ourPubkeys().catch(() => null);
  return {
    invoice: inv.invoice_address,
    paymentHash,
    answers: n,
    amountShannons: amount.toString(),
    expiresAt: Date.now() + WALLET_INVOICE_SECS * 1000,
    payee: keys?.byRole.paymaster ?? null,
    nodeAddress: config.publicNodeAddress || null,
  };
}

// --- Fiber wallets in a browser (Amendment 4) -----------------------------------------------
// Where a browser wallet finds our node, and whether it may open a channel now. The paymaster
// funds its side of every channel it accepts (auto_accept_channel_ckb_funding_amount), so the
// room left is bounded by the cap and by the paymaster's own on-chain CKB.
const ONCHAIN_KEEP = 300n * SHANNONS_PER_CKB; // left on chain for fees and our own channel needs
let walletNodeCache = { at: 0, value: null };

async function onChainCapacity(lockScript) {
  const res = await fetch(config.ckbRpcUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "get_cells_capacity", params: [{ script: lockScript, script_type: "lock" }] }),
    signal: AbortSignal.timeout(8000),
  });
  const body = await res.json();
  if (body.error || !body.result) throw new Error(body.error?.message || "no capacity result");
  return BigInt(body.result.capacity);
}

export async function walletNode(now = Date.now()) {
  if (walletNodeCache.value && now - walletNodeCache.at < 30_000) return walletNodeCache.value;
  const node = config.nodes.paymaster;
  const [info, keys, { channels = [] }] = await Promise.all([fiber.nodeInfo(node), ourPubkeys(), fiber.listChannels(node, {})]);
  const ourShare = BigInt(info.auto_accept_channel_ckb_funding_amount ?? 0);
  const minFunding = BigInt(info.open_channel_auto_accept_min_ckb_funding_amount ?? 0);
  const outsideOpen = channels.filter((c) => !keys.set.has(bare(c.pubkey)) && c.state?.state_name !== "Closed").length;
  let byFunds = Infinity; // unknown balance: the cap still applies
  if (info.default_funding_lock_script && ourShare > 0n) {
    const free = await onChainCapacity(info.default_funding_lock_script).catch(() => null);
    if (free !== null) byFunds = free > ONCHAIN_KEEP ? Number((free - ONCHAIN_KEEP) / ourShare) : 0;
  }
  const value = {
    pubkey: bare(info.pubkey),
    nodeAddress: config.publicNodeAddress || null,
    wssAddress: config.publicWssAddress || null,
    ckbRpcUrl: config.publicCkbRpcUrl || null,
    channelSlotsLeft: ourShare === 0n ? 0 : Math.max(0, Math.min(config.outsideChannelCap - outsideOpen, byFunds)),
    minChannelCkb: Number(minFunding / SHANNONS_PER_CKB),
    recommendedCkb: 200,
  };
  walletNodeCache = { at: now, value };
  return value;
}

// Ask the paymaster whether the invoice was paid. Paid credits the answers exactly once, however
// many pollers ask; an invoice past its time is cancelled on the node first, so it can't be paid
// after we have given up on it.
async function pollWalletIn(row) {
  const node = config.nodes.paymaster;
  let { status } = await fiber.getInvoice(node, row.payment_hash);
  if (status === "Open" && Date.now() > row.created_at + (WALLET_INVOICE_SECS + 300) * 1000) {
    await fiber.cancelInvoice(node, row.payment_hash).catch(() => {});
    ({ status } = await fiber.getInvoice(node, row.payment_hash));
  }
  if (status === "Paid") ledger.settleWalletIn(row, { status }, answersIn(row));
  else if (status === "Expired" || status === "Cancelled") ledger.finishPending(row, "FAILED", { status });
  return { status };
}

export async function walletInvoiceStatus(userId, paymentHash) {
  checkUser(userId);
  const row = ledger.getByHash(String(paymentHash ?? ""));
  if (!row || row.role !== "wallet_in" || row.user_id !== userId)
    throw Object.assign(new Error("no such invoice"), { httpStatus: 404, httpClass: "refusal" });
  if (row.status === "PENDING") await pollWalletIn(row);
  const now = ledger.getByHash(row.payment_hash);
  return {
    status: { SETTLED: "paid", FAILED: "expired", PENDING: "waiting" }[now.status],
    answers: answersIn(now),
    answersLeft: ledger.answersLeft(userId),
  };
}

// --- 2. Take your balance with you ------------------------------------------------------
// Rupiah top-ups are simulated on testnet, so a payout of real testnet CKB is capped.
export const PAYOUT_PER_USER_PER_DAY = 100; // answers
export const PAYOUT_PER_DAY = 1000; // answers, all users
const payoutByUser = new Map();
let payoutDay = { day: "", total: 0 };

const attrOf = (inv, name) => inv?.data?.attrs?.find((a) => a && name in a)?.[name];

async function cashOutToWallet(userId, invoice, now = Date.now()) {
  checkUser(userId);
  if (typeof invoice !== "string" || invoice.trim().length < 20 || invoice.length > 2000)
    throw badRequest("invoice must be a Fiber invoice from your wallet");
  const text = invoice.trim();
  const unused = ledger.answersLeft(userId);
  if (unused <= 0) throw new DomainRefusal("nothing to refund");
  const refundable = unused - Math.min(unused, starterUnspent(userId));
  if (refundable <= 0) throw new DomainRefusal("starter answers can't be refunded");

  let parsed;
  try {
    parsed = await fiber.parseInvoice(config.nodes.paymaster, text);
  } catch (e) {
    if (!e.rpcError) throw e; // the node is unreachable: a transport error, not the user's fault
    throw new DomainRefusal("that isn't a Fiber invoice we can read");
  }
  const inv = parsed.invoice;
  if (inv?.currency !== "Fibt") throw new DomainRefusal("use a testnet invoice (Fibt) — Araknet runs on CKB testnet");
  if (attrOf(inv, "udt_script")) throw new DomainRefusal("use an invoice in CKB, not a token");
  const payee = bare(attrOf(inv, "payee_public_key"));
  const keys = await ourPubkeys();
  if (!payee || keys.set.has(payee)) throw new DomainRefusal("that invoice isn't from your own wallet");
  const issued = Number(BigInt(inv.data?.timestamp ?? 0));
  const expirySecs = Number(BigInt(attrOf(inv, "expiry_time") ?? 3600));
  if (issued + expirySecs * 1000 < now + 30_000) throw new DomainRefusal("that invoice has expired — make a new one");
  if (inv.amount === undefined || inv.amount === null) throw new DomainRefusal("the invoice needs an amount");
  // Read the balance again: the node calls above wait, and two payouts asked at once must not
  // reach the starter answers. Nothing below waits until the answers are reserved.
  const unusedNow = ledger.answersLeft(userId);
  const refundableNow = unusedNow - Math.min(unusedNow, starterUnspent(userId));
  const amount = BigInt(inv.amount);
  const n = Number(amount / PRICE);
  if (amount % PRICE !== 0n || n < 1 || n > refundableNow)
    throw new DomainRefusal(`the invoice must be for a whole number of answers, at most ${Math.max(0, refundableNow)}`, {
      maxAnswers: Math.max(0, refundableNow), priceShannons: PRICE.toString(),
    });

  const day = new Date(now).toISOString().slice(0, 10);
  if (payoutDay.day !== day) {
    payoutDay = { day, total: 0 };
    payoutByUser.clear();
  }
  const mine = payoutByUser.get(userId) ?? 0;
  const left = Math.min(PAYOUT_PER_USER_PER_DAY - mine, PAYOUT_PER_DAY - payoutDay.total);
  if (n > left)
    throw tooMany(
      left > 0 ? `on testnet at most ${left} more answers can go to a wallet today` : "payouts to wallets are used up for today",
      { maxAnswers: Math.max(0, left) },
    );

  const paymentHash = parsed.payment_hash ?? inv.data?.payment_hash;
  const row = { userId, sessionId: userId, messageN: nextMessageN(), role: "wallet_out", paymentHash, invoice: text, preimage: null, amountShannons: amount.toString() };
  try {
    if (!ledger.reserveWalletOut(row, n)) throw new DomainRefusal("nothing to refund");
  } catch (e) {
    if (e.reused) throw new DomainRefusal("that invoice was already used — make a new one");
    throw e;
  }
  payoutByUser.set(userId, mine + n);
  payoutDay.total += n;

  const stored = ledger.getRow(row.sessionId, row.messageN, "wallet_out");
  inFlight.add(rowKey(stored));
  let payment;
  try {
    payment = await settleWalletOut(stored);
  } finally {
    inFlight.delete(rowKey(stored));
  }
  if (payment.status !== "Success") {
    if (payment.status === "Failed") {
      payoutByUser.set(userId, Math.max(0, (payoutByUser.get(userId) ?? n) - n));
      payoutDay.total = Math.max(0, payoutDay.total - n);
      throw new SettlementFailure(`couldn't pay your wallet (${String(payment.failed_error ?? "no route").slice(0, 120)}) — your ${n} answers are back`);
    }
    throw new SettlementFailure("the payment to your wallet is still in flight — your answers stay reserved until it ends");
  }
  return {
    paidOutShannons: amount.toString(),
    answers: n,
    answersLeft: ledger.answersLeft(userId),
    receipt: { paymentHash, amountShannons: amount.toString(), feeShannons: BigInt(payment.fee ?? 0).toString() },
  };
}

// Pay the user's invoice, or find out what happened to it after a restart. Never re-sends a
// payment the node already knows; a refused or failed one gives the answers back, once.
async function settleWalletOut(row) {
  const node = config.nodes.paymaster;
  const answers = answersIn(row);
  let known = await fiber.getPayment(node, row.payment_hash).catch((e) => {
    if (/not ?found/i.test(e.message)) return null;
    throw e;
  });
  if (!known) {
    try {
      await fiber.sendPayment(node, row.invoice);
    } catch (e) {
      if (!e.rpcError) throw e;
      known = await fiber.getPayment(node, row.payment_hash).catch(() => null);
      if (!known) {
        const refused = { status: "Failed", failed_error: e.message.replace(/^send_payment:\s*/, "") };
        ledger.finishWalletOut(row, "FAILED", refused, answers);
        return refused;
      }
    }
  }
  const payment = await fiber.awaitPaymentSettled(node, row.payment_hash);
  if (payment.status === "Success") ledger.finishWalletOut(row, "SETTLED", payment, answers);
  else if (payment.status === "Failed") ledger.finishWalletOut(row, "FAILED", payment, answers);
  return payment;
}

// --- 3. Outside resellers ---------------------------------------------------------------
export function outsideResellers() {
  try {
    const raw = JSON.parse(readFileSync(config.resellersPath, "utf8"));
    return (Array.isArray(raw) ? raw : raw.resellers ?? [])
      .map((r) => ({ code: String(r.code ?? "").trim().toLowerCase(), name: String(r.name ?? r.code ?? "").slice(0, 60), pubkey: bare(r.pubkey) }))
      .filter((r) => /^[a-z0-9-]{3,32}$/.test(r.code) && /^0[23][0-9a-f]{64}$/.test(r.pubkey));
  } catch {
    return [];
  }
}

export function referral(userId, code) {
  checkUser(userId);
  const wanted = String(code ?? "").trim().toLowerCase();
  const all = outsideResellers();
  const found = all.find((r) => r.code === wanted);
  if (!found) throw Object.assign(new Error("unknown reseller code"), { httpStatus: 404, httpClass: "refusal" });
  const row = ledger.setReferral(userId, found.code, found.pubkey); // the first code a user brings stays
  const theirs = all.find((r) => r.code === row.code);
  return { code: row.code, name: theirs?.name ?? row.code, applied: row.code === found.code };
}

// Keysend the commission to the outside reseller's node. The row is written before sending;
// the hash is known only once the node accepts the payment. If the backend stops in between,
// the row is marked for a manual check and never sent again — a reseller is never paid twice.
async function payCommissionOutside({ userId, sessionId, messageN, pubkey, amount }) {
  const fresh = ledger.insertPending({
    userId, sessionId, messageN, role: "commission_ext",
    paymentHash: null, invoice: `keysend:${pubkey}`, preimage: null, amountShannons: amount.toString(),
  });
  const row = ledger.getRow(sessionId, messageN, "commission_ext");
  if (!fresh) return row; // already handled — idempotent replay
  return sendOutsideCommission(row);
}

async function sendOutsideCommission(row) {
  const node = config.nodes.paymaster;
  const pubkey = row.invoice.replace(/^keysend:/, "");
  inFlight.add(rowKey(row));
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      // Forget a failed attempt's hash before sending again: if the backend stops mid-send, the
      // row then has no hash and goes to a manual check instead of being paid a second time.
      if (attempt > 0) ledger.recordHash(row, null, null);
      let sent;
      try {
        sent = await fiber.sendKeysend(node, pubkey, BigInt(row.amount_shannons));
      } catch (e) {
        if (!e.rpcError) throw e; // unknown whether it left: the row stays for the check
        if (attempt === 1) {
          ledger.finishPending(row, "FAILED", { status: "Failed", failed_error: e.message.replace(/^send_payment:\s*/, ""), retryable: true });
          return ledger.getRow(row.session_id, row.message_n, row.role);
        }
        continue;
      }
      ledger.recordHash(row, sent.payment_hash, null);
      const payment = await settleCommissionOutside({ ...row, payment_hash: sent.payment_hash }, attempt === 0);
      if (payment.status !== "Failed") break;
    }
  } finally {
    inFlight.delete(rowKey(row));
  }
  return ledger.getRow(row.session_id, row.message_n, row.role);
}

async function settleCommissionOutside(row, mayRetry = false) {
  if (!row.payment_hash) {
    ledger.finishPending(row, "FAILED", {
      status: "NeedsCheck",
      failed_error: "the backend stopped before the keysend's hash was recorded — check the paymaster's payments before paying this commission",
    });
    return { status: "NeedsCheck" };
  }
  const payment = await fiber.awaitPaymentSettled(config.nodes.paymaster, row.payment_hash);
  if (payment.status === "Success") {
    ledger.recordHash(row, row.payment_hash, payment.payment_preimage ?? null);
    ledger.finishPending(row, "SETTLED", payment);
  } else if (payment.status === "Failed" && !mayRetry) {
    ledger.finishPending(row, "FAILED", { ...payment, retryable: true });
  }
  return payment;
}

// A commission the node refused or that failed outright moved no money, so it is safe to try
// again — every 5 minutes, for as long as the reseller's node is away.
async function retryOutsideCommissions(now = Date.now()) {
  const rows = ledger.rowsWith("commission_ext", "FAILED").filter((r) => now - (r.settled_at ?? 0) > 5 * 60_000);
  for (const r of rows) {
    let result;
    try {
      result = JSON.parse(r.result_json ?? "null");
    } catch {
      continue;
    }
    if (!result?.retryable) continue;
    if (!ledger.reopenForRetry(r)) continue;
    await sendOutsideCommission(ledger.getRow(r.session_id, r.message_n, r.role)).catch(() => {});
  }
}

// --- background watcher (started by the server only) ----------------------------------
const OUTSIDE_ROLES = new Set(["wallet_in", "wallet_out", "commission_ext"]);
export async function watchOnce(now = Date.now()) {
  await watchExternalChannels().catch(() => {});
  for (const row of ledger.pendingRows()) {
    if (!OUTSIDE_ROLES.has(row.role) || inFlight.has(rowKey(row))) continue;
    // A payment another process may still be making is left a minute before anyone checks it.
    if (row.role !== "wallet_in" && now - row.created_at < 60_000) continue;
    await settleRow(row).catch(() => {});
  }
  await retryOutsideCommissions(now).catch(() => {});
  reconcilerClean = stuck(ledger.pendingRows()).length === 0 || reconcilerClean;
}

export function startWatchers(everyMs = 3000) {
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await watchOnce();
    } finally {
      busy = false;
    }
  }, everyMs);
  timer.unref?.();
  return timer;
}
