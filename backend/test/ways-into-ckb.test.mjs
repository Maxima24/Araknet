// Ways into CKB (Amendment 3): pay with your own Fiber wallet, take your balance with you, and
// outside resellers paid by keysend — plus the books check that has to account for all three.
// The three nodes are small scripted JSON-RPC servers on this machine that answer the fnn
// methods these paths call, so every outcome (paid, expired, refused, failed) can be chosen.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const hex = (n) => "0x" + BigInt(n).toString(16);
const CKB = 100_000_000n;
const KEYS = {
  paymaster: "02" + "a1".repeat(32),
  service: "03" + "b2".repeat(32),
  reseller: "02" + "c3".repeat(32),
  wallet: "03" + "d4".repeat(32), // someone's own Fiber wallet
  shop: "02" + "e5".repeat(32), // an outside reseller
};

function scriptedNode(role) {
  const st = { pubkey: KEYS[role], channels: [], peers: [], invoices: new Map(), payments: new Map(), sends: [], parsed: new Map(), refuseSend: null, payStatus: "Success", fee: 0n };
  const methods = {
    node_info: () => ({ pubkey: st.pubkey, node_name: `araknet-${role}` }),
    list_channels: () => ({ channels: st.channels }),
    list_peers: () => ({ peers: st.peers }),
    new_invoice: ([p]) => {
      const hash = "0x" + createHash("sha256").update(Buffer.from(p.payment_preimage.slice(2), "hex")).digest("hex");
      st.invoices.set(hash, { status: "Open", amount: p.amount });
      return { invoice_address: `fibt${hash.slice(2, 40)}`, invoice: { amount: p.amount } };
    },
    get_invoice: ([p]) => {
      const inv = st.invoices.get(p.payment_hash);
      if (!inv) throw new Error("invoice not found");
      return { status: inv.status };
    },
    cancel_invoice: ([p]) => (st.invoices.get(p.payment_hash).status = "Cancelled", {}),
    parse_invoice: ([p]) => {
      const inv = st.parsed.get(p.invoice);
      if (!inv) throw new Error("invalid invoice");
      return { invoice: inv };
    },
    send_payment: ([p]) => {
      st.sends.push(p);
      if (st.refuseSend) throw new Error(st.refuseSend);
      let hash, preimage;
      if (p.keysend) {
        preimage = "0x" + randomBytes(32).toString("hex");
        hash = "0x" + createHash("sha256").update(Buffer.from(preimage.slice(2), "hex")).digest("hex");
      } else hash = st.parsed.get(p.invoice).data.payment_hash;
      st.payments.set(hash, { payment_hash: hash, status: st.payStatus, fee: hex(st.fee), payment_preimage: st.payStatus === "Success" ? preimage ?? null : null });
      return { payment_hash: hash, status: "Created" };
    },
    get_payment: ([p]) => {
      const pay = st.payments.get(p.payment_hash);
      if (!pay) throw new Error("Payment session not found");
      return pay;
    },
  };
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const { id, method, params } = JSON.parse(body);
      let reply;
      try {
        reply = { jsonrpc: "2.0", id, result: methods[method](params) };
      } catch (e) {
        reply = { jsonrpc: "2.0", id, error: { code: -1, message: e.message } };
      }
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(reply));
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ st, server, url: `http://127.0.0.1:${server.address().port}` })));
}

const nodes = {};
for (const role of ["paymaster", "service", "reseller"]) nodes[role] = await scriptedNode(role);
const dir = mkdtempSync(join(tmpdir(), "araknet-ways-"));
process.env.ARAKNET_DB = join(dir, "test.db");
process.env.ARAKNET_LLM_STORE = join(dir, "llm.json");
process.env.ARAKNET_RESELLERS = join(dir, "resellers.json");
process.env.ARAKNET_BASELINE = join(dir, "baseline.json");
process.env.FIBER_PAYMASTER_RPC = nodes.paymaster.url;
process.env.FIBER_SERVICE_RPC = nodes.service.url;
process.env.FIBER_RESELLER_RPC = nodes.reseller.url;
writeFileSync(process.env.ARAKNET_RESELLERS, JSON.stringify([{ code: "warung-sari", name: "Warung Sari", pubkey: KEYS.shop }]));
writeFileSync(process.env.ARAKNET_BASELINE, JSON.stringify({ paymaster: String(4700n * CKB), service: String(900n * CKB), reseller: "0" }));

const billing = await import("../src/billing.js");
const ledger = await import("../src/ledger.js");
const PM = nodes.paymaster.st;
test.after(() => Object.values(nodes).forEach((n) => n.server.close()));

const channel = (id, peer, local, state = "ChannelReady") => ({ channel_id: id, pubkey: KEYS[peer], local_balance: hex(local), remote_balance: "0x0", state: { state_name: state } });
// Internal channels at their baseline: the books start balanced with an empty ledger.
PM.channels = [channel("0xpm-svc", "service", 4600n * CKB), channel("0xpm-rsl", "reseller", 100n * CKB)];
nodes.service.st.channels = [channel("0xsvc-pm", "paymaster", 900n * CKB)];
nodes.reseller.st.channels = [channel("0xrsl-pm", "paymaster", 0n)];

// An invoice from someone's own wallet, as parse_invoice returns it.
let invoiceCount = 0;
function walletInvoiceFor(shannons, { currency = "Fibt", payee = KEYS.wallet, issuedAt = Date.now(), expiry = 3600 } = {}) {
  const text = `fibt1walletinvoice${++invoiceCount}`.padEnd(40, "q");
  const hash = "0x" + createHash("sha256").update(text).digest("hex");
  PM.parsed.set(text, {
    currency,
    amount: hex(shannons),
    data: { timestamp: hex(issuedAt), payment_hash: hash, attrs: [{ expiry_time: hex(expiry) }, { payee_public_key: payee }] },
  });
  return text;
}

test("best case: a wallet top-up is credited once, however many times it is polled", async () => {
  const inv = await billing.walletInvoice("w1", 10);
  assert.equal(inv.amountShannons, String(10n * 10_000_000n));
  assert.equal(inv.payee, KEYS.paymaster);
  assert.equal((await billing.walletInvoiceStatus("w1", inv.paymentHash)).status, "waiting");
  assert.equal(ledger.answersLeft("w1"), 0);
  PM.invoices.get(inv.paymentHash).status = "Paid";
  const polls = await Promise.all([1, 2, 3].map(() => billing.walletInvoiceStatus("w1", inv.paymentHash)));
  assert.ok(polls.every((p) => p.status === "paid"));
  await billing.watchOnce(); // the background watcher asks again
  assert.equal(ledger.answersLeft("w1"), 10);
  const row = ledger.getByHash(inv.paymentHash);
  assert.equal(row.status, "SETTLED");
});

test("worst case: an expired wallet invoice credits nothing, and only its owner can ask about it", async () => {
  const inv = await billing.walletInvoice("w2", 5);
  await assert.rejects(() => billing.walletInvoiceStatus("someone-else", inv.paymentHash), (e) => e.httpStatus === 404);
  PM.invoices.get(inv.paymentHash).status = "Expired";
  assert.equal((await billing.walletInvoiceStatus("w2", inv.paymentHash)).status, "expired");
  assert.equal(ledger.answersLeft("w2"), 0);
  await assert.rejects(() => billing.walletInvoice("w2", 501), billing.DomainRefusal);
  await assert.rejects(() => billing.walletInvoice("w2", 0), billing.DomainRefusal);
});

test("best case: unused bought answers go to the user's own wallet; the answers leave the balance", async () => {
  billing.topUp("p1", 8);
  const sendsBefore = PM.sends.length;
  const out = await billing.cashOut("p1", walletInvoiceFor(5n * 10_000_000n));
  assert.equal(out.answers, 5);
  assert.equal(out.paidOutShannons, String(5n * 10_000_000n));
  assert.equal(out.answersLeft, 3);
  assert.equal(PM.sends.length, sendsBefore + 1);
  assert.ok(PM.sends.at(-1).invoice, "paid by invoice from the paymaster");
});

test("worst case: a payout invoice for the wrong amount is refused before any money moves", async () => {
  billing.topUp("p2", 4);
  const sendsBefore = PM.sends.length;
  for (const bad of [5n * 10_000_000n, 15_000_000n]) // more than unused; not a whole answer
    await assert.rejects(() => billing.cashOut("p2", walletInvoiceFor(bad)), billing.DomainRefusal);
  await assert.rejects(() => billing.cashOut("p2", walletInvoiceFor(10_000_000n, { currency: "Fibb" })), /testnet/);
  await assert.rejects(() => billing.cashOut("p2", walletInvoiceFor(10_000_000n, { payee: KEYS.service })), /your own wallet/);
  await assert.rejects(() => billing.cashOut("p2", walletInvoiceFor(10_000_000n, { issuedAt: Date.now() - 7200_000 })), /expired/);
  await assert.rejects(() => billing.cashOut("p2", "not an invoice at all, but long enough"), billing.DomainRefusal);
  assert.equal(PM.sends.length, sendsBefore);
  assert.equal(ledger.answersLeft("p2"), 4);
  assert.equal(ledger.receipts("p2").filter((r) => r.role === "wallet_out").length, 0);
});

test("worst case: starter answers are never paid out to a wallet", async () => {
  billing.welcome("p3", "198.51.100.30");
  await assert.rejects(() => billing.cashOut("p3", walletInvoiceFor(3n * 10_000_000n)), /starter answers/);
  billing.topUp("p3", 5);
  await assert.rejects(() => billing.cashOut("p3", walletInvoiceFor(6n * 10_000_000n)), (e) => e.details?.maxAnswers === 5);
  assert.equal((await billing.cashOut("p3", walletInvoiceFor(5n * 10_000_000n))).answersLeft, 3);
});

test("worst case: a payout that fails gives the answers back; a used invoice can't be used again", async () => {
  billing.topUp("p4", 6);
  PM.payStatus = "Failed";
  await assert.rejects(() => billing.cashOut("p4", walletInvoiceFor(6n * 10_000_000n)), /answers are back/);
  PM.payStatus = "Success";
  assert.equal(ledger.answersLeft("p4"), 6);
  PM.refuseSend = "no path found";
  await assert.rejects(() => billing.cashOut("p4", walletInvoiceFor(6n * 10_000_000n)), /no path found/);
  PM.refuseSend = null;
  assert.equal(ledger.answersLeft("p4"), 6);
  const once = walletInvoiceFor(2n * 10_000_000n);
  await billing.cashOut("p4", once);
  await assert.rejects(() => billing.cashOut("p4", once), /already used/);
  assert.equal(ledger.answersLeft("p4"), 4);
});

test("worst case: payouts stop at 100 answers per user per day on testnet", async () => {
  billing.topUp("p5", 150);
  await assert.rejects(() => billing.cashOut("p5", walletInvoiceFor(101n * 10_000_000n)), (e) => e.httpStatus === 429 && e.details.maxAnswers === 100);
  await billing.cashOut("p5", walletInvoiceFor(100n * 10_000_000n));
  await assert.rejects(() => billing.cashOut("p5", walletInvoiceFor(10_000_000n)), (e) => e.httpStatus === 429);
  assert.equal(ledger.answersLeft("p5"), 50);
});

test("best case: a referred user's commission goes to the outside reseller by keysend", async () => {
  assert.throws(() => billing.referral("r1", "nobody"), (e) => e.httpStatus === 404);
  assert.deepEqual(billing.referral("r1", "Warung-Sari"), { code: "warung-sari", name: "Warung Sari", applied: true });
  ledger.creditAnswers("r1", 1);
  ledger.insertPending({ userId: "r1", sessionId: "r1s", messageN: 1, role: "answer", paymentHash: "0x" + "01".repeat(32), invoice: "i", preimage: "0x00", amountShannons: "10000000" });
  ledger.settleAnswer("r1s", 1, "r1", { status: "Success" }, 1);
  await billing.payCommission("r1", "r1s", 1);
  const row = ledger.getRow("r1s", 1, "commission_ext");
  assert.equal(row.status, "SETTLED");
  assert.equal(row.amount_shannons, "1000000");
  const sent = PM.sends.at(-1);
  assert.equal(sent.keysend, true);
  assert.equal(sent.target_pubkey, KEYS.shop);
  assert.equal(row.payment_hash, "0x" + createHash("sha256").update(Buffer.from(row.preimage.slice(2), "hex")).digest("hex"));
  assert.equal(ledger.getRow("r1s", 1, "commission"), undefined); // our own reseller isn't paid too
  await billing.payCommission("r1", "r1s", 1); // a replay pays nobody again
  assert.equal(PM.sends.filter((s) => s.keysend).length, 1);
});

test("worst case: an outside commission with no recorded hash is never sent again", async () => {
  ledger.insertPending({ userId: "r2", sessionId: "r2s", messageN: 1, role: "commission_ext", paymentHash: null, invoice: `keysend:${KEYS.shop}`, preimage: null, amountShannons: "1000000" });
  const row = ledger.getRow("r2s", 1, "commission_ext");
  ledger.openLedger().prepare("UPDATE payments SET created_at=? WHERE session_id='r2s'").run(Date.now() - 120_000);
  const sendsBefore = PM.sends.length;
  await billing.watchOnce();
  await billing.watchOnce(Date.now() + 3600_000); // even an hour later, with retries running
  const after = ledger.getRow(row.session_id, 1, "commission_ext");
  assert.equal(after.status, "FAILED");
  assert.equal(JSON.parse(after.result_json).status, "NeedsCheck");
  assert.equal(PM.sends.length, sendsBefore);
});

test("best case: a commission the reseller's node refused is tried again later, once it moved no money", async () => {
  billing.referral("r3", "warung-sari");
  ledger.creditAnswers("r3", 1);
  ledger.insertPending({ userId: "r3", sessionId: "r3s", messageN: 1, role: "answer", paymentHash: "0x" + "03".repeat(32), invoice: "i", preimage: "0x00", amountShannons: "10000000" });
  ledger.settleAnswer("r3s", 1, "r3", { status: "Success" }, 1);
  PM.refuseSend = "peer offline";
  await billing.payCommission("r3", "r3s", 1);
  assert.equal(ledger.getRow("r3s", 1, "commission_ext").status, "FAILED");
  PM.refuseSend = null;
  await billing.watchOnce(Date.now() + 10 * 60_000);
  assert.equal(ledger.getRow("r3s", 1, "commission_ext").status, "SETTLED");
});

test("books: an outside channel leaves the original books exactly as they were", async () => {
  const before = await billing.reconcile();
  const outsideExpected = BigInt(before.outside.channels.paymaster.expected); // this file's wallet flows
  // A channel the paymaster opens to a wallet: seen while still opening, then ready and used.
  PM.channels.push(channel("0xpm-wallet", "wallet", 200n * CKB, "AwaitingChannelReady"));
  await billing.watchExternalChannels();
  PM.channels.at(-1).state = { state_name: "ChannelReady" };
  PM.channels.at(-1).local_balance = hex(200n * CKB + outsideExpected);
  const after = await billing.reconcile();
  assert.deepEqual(after.channelDeltas, before.channelDeltas); // internal channels only
  assert.equal(after.balancedInternal, before.balancedInternal);
  assert.equal(after.outside.channels.paymaster.channels, 1);
  assert.equal(after.outside.balanced, true, JSON.stringify(after.outside));
  // Money leaving the outside channel that the ledger doesn't explain shows as unbalanced.
  PM.channels.at(-1).local_balance = hex(200n * CKB + outsideExpected - 1n);
  const off = await billing.reconcile();
  assert.equal(off.outside.balanced, false);
  assert.equal(off.balanced, false);
  assert.deepEqual(off.channelDeltas, before.channelDeltas);
});

test("books: when every channel matches the ledger, both checks pass", async () => {
  const before = await billing.reconcile();
  // Internal channels moved only by this file's own commissions to our reseller (none) and answers
  // paid outside the nodes here, so put the internal channels exactly at baseline + ledger flows.
  const svcDelta = BigInt(before.serviceReceipts) - BigInt(before.refunds) + BigInt(before.smokeTestSpend);
  const rslDelta = BigInt(before.resellerReceipts);
  nodes.service.st.channels[0].local_balance = hex(900n * CKB + svcDelta);
  nodes.reseller.st.channels[0].local_balance = hex(rslDelta);
  const pmDelta = BigInt(before.refunds) - BigInt(before.userSpend) - BigInt(before.smokeTestSpend) - BigInt(before.resellerReceipts);
  PM.channels[0].local_balance = hex(4600n * CKB + pmDelta);
  PM.channels.at(-1).local_balance = hex(200n * CKB + BigInt(before.outside.channels.paymaster.expected));
  const now = await billing.reconcile();
  assert.equal(now.balancedInternal, true);
  assert.equal(now.outside.balanced, true);
  assert.equal(now.balanced, true);
});

test("status: outside resellers show name, key and whether they're connected — never an address", async () => {
  PM.peers = [{ pubkey: KEYS.shop, address: "/ip4/192.0.2.10/tcp/8228" }];
  const s = await billing.status(Date.now() + 60_000);
  assert.deepEqual(s.outsideResellers, [{ name: "Warung Sari", pubkey: KEYS.shop, online: true, channelReady: false }]);
  assert.ok(!JSON.stringify(s).includes("192.0.2.10"));
  assert.equal(s.nodes.find((n) => n.role === "paymaster").outsideChannels, 1);
});

test("receipts: a preimage is shown only after its payment settled", async () => {
  const inv = await billing.walletInvoice("w3", 2);
  const pending = billing.receiptsWithAnswers("w3").find((r) => r.payment_hash === inv.paymentHash);
  assert.equal(pending.preimage, null);
  PM.invoices.get(inv.paymentHash).status = "Paid";
  await billing.walletInvoiceStatus("w3", inv.paymentHash);
  assert.ok(billing.receiptsWithAnswers("w3").find((r) => r.payment_hash === inv.paymentHash).preimage);
});
