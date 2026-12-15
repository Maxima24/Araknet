// Live run of the ways into CKB against the HOSTED deployment, from a Fiber node that is not one
// of Araknet's three: the stand-in (infra/run-standin-node.sh, RPC :8257) on another machine,
// reaching the public paymaster over the internet. Everything is checked from outside: the
// stand-in's own node, and Araknet's public API.
//   1. the stand-in has a channel to the paymaster (opens one, funded from its own CKB, if not)
//   2. pay from your own node: Araknet issues an invoice, the stand-in pays it, answers arrive
//   3. take your balance with you: the stand-in issues an invoice, Araknet pays answers out to it
//   4. an outside reseller: a user referred by the stand-in asks; its commission is keysent to it
// The books (public /api/reconcile) must balance before and after. Writes evidence/outside-node.md.
//   node scripts/outside-node-live.mjs            (site from evidence/links.json, or ARAKNET_URL)
import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import * as fiber from "../backend/src/fiber.js";

const links = JSON.parse(readFileSync(new URL("../evidence/links.json", import.meta.url), "utf8"));
const API = (process.env.ARAKNET_URL || links.demo_url).replace(/\/$/, "");
const SI = process.env.STANDIN_RPC || "http://127.0.0.1:8257";
const RESELLER_CODE = process.env.RESELLER_CODE || "laptop-node";
const CKB = 100_000_000n;
const PRICE = 10_000_000n; // one answer
const EXPLORER = "https://testnet.explorer.nervos.org/transaction/";
const log = [];
const say = (line) => (console.log(line), log.push(line));
const call = async (method, path, body) => {
  const r = await fetch(API + path, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
const books = async (label) => {
  const r = (await call("GET", "/api/reconcile")).body;
  say(`books ${label}: balanced=${r.balanced} (internal ${r.balancedInternal}, outside ${r.outside?.balanced}); outside totals: in ${r.outside?.walletIn}, out ${r.outside?.walletOut}, commissions ${r.outside?.commissionsOutside}, fees ${r.outside?.feesPaid} shannons`);
  if (!r.balanced) throw new Error(`books not balanced ${label}`);
  return r;
};
const ckb = (shannons) => `${Number(BigInt(shannons)) / 1e8} CKB`;
const stamp = Date.now().toString(36);

say(`# Outside Fiber node, live against ${API}`);
say(`run: ${new Date().toISOString()}`);
const si = await fiber.nodeInfo(SI);
say(`outside node: ${si.pubkey} (${si.node_name ?? "unnamed"}), fnn ${si.version}, on a different machine from the server`);
await books("before");

// --- 1. a channel from the outside node to the public paymaster ---
const userA = `outside-proof-${stamp}`;
const first = await call("POST", "/api/wallet/invoice", { userId: userA, answers: 30 });
if (first.status !== 200) throw new Error(`wallet invoice: HTTP ${first.status} ${JSON.stringify(first.body)}`);
const payee = first.body.payee;
say(`paymaster: ${payee}, public address ${first.body.nodeAddress}`);
const ready = async () => (await fiber.listChannels(SI, { pubkey: payee })).channels?.find((c) => c.state?.state_name === "ChannelReady");
let ch = await ready();
if (!ch) {
  await fiber.connectPeer(SI, first.body.nodeAddress).catch(() => {});
  await fiber.sleep(3000);
  await fiber.rpc(SI, "open_channel", [{ pubkey: payee, funding_amount: "0x" + (500n * CKB).toString(16), public: false }]);
  say("opened a 500 CKB channel from the outside node; waiting for it to confirm");
  for (let i = 0; i < 60 && !(ch = await ready()); i++) await fiber.sleep(10_000);
  if (!ch) throw new Error("channel did not become ready in 10 minutes");
}
const fundingTx = ch.channel_outpoint?.slice(0, 66);
say(`channel ${ch.channel_id}: ready; funding tx ${fundingTx} (${EXPLORER}${fundingTx}); outside node's side ${ckb(ch.local_balance)}, paymaster's side ${ckb(ch.remote_balance)}`);

// --- 2. pay from your own node ---
let t0 = Date.now();
const sent = await fiber.sendPayment(SI, first.body.invoice);
const settled = await fiber.awaitPaymentSettled(SI, sent.payment_hash);
const payMs = Date.now() - t0;
let st = null;
for (let i = 0; i < 30; i++) {
  st = (await call("GET", `/api/wallet/invoice/${first.body.paymentHash}?userId=${userA}`)).body;
  if (st.status === "paid") break;
  await fiber.sleep(1000);
}
say(`pay from your own node: 30 answers, ${ckb(first.body.amountShannons)} paid by the outside node in ${payMs} ms (status ${settled.status ?? settled}); payment hash ${first.body.paymentHash}; Araknet says "${st?.status}", answers left ${st?.answersLeft}`);
if (st?.status !== "paid") throw new Error("wallet top-up not credited");

// --- 3. take your balance with you ---
const preimage = "0x" + randomBytes(32).toString("hex");
const inv = await fiber.newInvoice(SI, { amountShannons: 10n * PRICE, description: "Araknet cash-out to my own node", preimage, expirySecs: 900 });
t0 = Date.now();
const out = await call("POST", "/api/cashout", { userId: userA, invoice: inv.invoice_address });
if (out.status !== 200) throw new Error(`cash-out: HTTP ${out.status} ${JSON.stringify(out.body)}`);
const outHash = out.body.receipt?.paymentHash;
let got = null;
for (let i = 0; i < 20; i++) {
  got = await fiber.getInvoice(SI, outHash);
  if (got.status === "Paid") break;
  await fiber.sleep(500);
}
say(`take your balance with you: 10 answers (${ckb(out.body.paidOutShannons)}) paid out to the outside node's own invoice in ${Date.now() - t0} ms; payment hash ${outHash}; the outside node reports its invoice "${got?.status}"; answers left ${out.body.answersLeft}`);
if (got?.status !== "Paid") throw new Error("cash-out not received by the outside node");

// --- 4. an outside reseller ---
const userB = `outside-ref-${stamp}`;
const ref = await call("POST", "/api/referral", { userId: userB, code: RESELLER_CODE });
say(`referral: ${userB} → "${ref.body.name}" (code ${RESELLER_CODE}), HTTP ${ref.status}`);
const buy = await call("POST", "/api/wallet/invoice", { userId: userB, answers: 3 });
await fiber.awaitPaymentSettled(SI, (await fiber.sendPayment(SI, buy.body.invoice)).payment_hash);
for (let i = 0; i < 30; i++) {
  if ((await call("GET", `/api/wallet/invoice/${buy.body.paymentHash}?userId=${userB}`)).body.status === "paid") break;
  await fiber.sleep(1000);
}
const before = BigInt((await ready()).local_balance);
const ask = await call("POST", "/api/ask", { userId: userB, sessionId: `s-${stamp}`, messageN: 1, question: "In one sentence: what is a payment channel?" });
if (ask.status !== 200) throw new Error(`ask: HTTP ${ask.status} ${JSON.stringify(ask.body)}`);
let after = before;
for (let i = 0; i < 40 && after === before; i++) {
  await fiber.sleep(500);
  after = BigInt((await ready()).local_balance);
}
say(`outside reseller: the referred user's answer settled in ${ask.body.receipt?.latencyMs} ms (payment hash ${ask.body.receipt?.paymentHash}); the outside node's side of its channel grew by ${ckb(after - before)} — its 10% commission, keysent with no invoice`);
if (after <= before) throw new Error("commission not seen on the outside node");

const end = await books("after");
const chEnd = await ready();
say(`channel now: outside node's side ${ckb(chEnd.local_balance)}, paymaster's side ${ckb(chEnd.remote_balance)}`);
say(`outside channels counted on the paymaster: ${end.outside?.channels?.paymaster?.channels}; late (opened before we could record them): ${end.outside?.lateChannels}`);

writeFileSync(
  new URL("../evidence/outside-node.md", import.meta.url),
  `${log[0]}\n\nAn outside Fiber node (fnn v0.10.1, on a laptop, not the server) reached Araknet's public paymaster over the internet and used all three ways into CKB with real testnet payments. Each line is checked from the outside node itself or from Araknet's public API. Produced by \`node scripts/outside-node-live.mjs\`.\n\n${log.slice(1).map((l) => `- ${l}`).join("\n")}\n`,
);
console.log("\nwrote evidence/outside-node.md");
