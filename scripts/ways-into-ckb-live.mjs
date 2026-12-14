// Live run of Amendment 3's ways into CKB, against the running backend (:3001) and a fourth fnn
// node that stands in for someone else's node (infra/run-standin-node.sh, RPC :8257):
//   1. the paymaster opens a channel to it (an outside channel: the books measure it separately)
//   2. take your balance with you — the stand-in issues an invoice, Araknet pays out answers to it
//   3. pay with your own Fiber wallet — Araknet issues an invoice, the stand-in pays it
//   4. an outside reseller — a referred user's answer, its commission keysent to the stand-in
// Books must balance before and after. Writes evidence/ways-into-ckb.md.
//   node scripts/ways-into-ckb-live.mjs
// The stand-in accepts a channel only with ~100 CKB of its own on chain: if it has less, this
// prints its testnet address to fund (https://faucet.nervos.org) and stops.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { randomBytes } from "node:crypto";
import * as fiber from "../backend/src/fiber.js";

const API = process.env.ARAKNET_API || "http://127.0.0.1:3001";
const PM = "http://127.0.0.1:8227";
const SI = "http://127.0.0.1:8257";
const CKB = 100_000_000n;
const FUNDING = 200n * CKB;
const log = [];
const say = (line) => (console.log(line), log.push(line));
const post = async (path, body) => {
  const r = await fetch(API + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const get = async (path) => (await fetch(API + path)).json();

// --- the stand-in's testnet address (RFC 0021 full address, bech32m) ---
const CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
function bech32m(hrp, bytes) {
  const polymod = (v) => {
    const g = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
    let c = 1;
    for (const x of v) {
      const b = c >>> 25;
      c = ((c & 0x1ffffff) << 5) ^ x;
      for (let i = 0; i < 5; i++) if ((b >>> i) & 1) c ^= g[i];
    }
    return c >>> 0;
  };
  const words = [];
  let acc = 0, bits = 0;
  for (const v of bytes) {
    acc = (acc << 8) | v;
    bits += 8;
    while (bits >= 5) words.push((acc >>> (bits -= 5)) & 31);
  }
  if (bits) words.push((acc << (5 - bits)) & 31);
  const hrpx = [...hrp].map((c) => c.charCodeAt(0) >> 5).concat([0], [...hrp].map((c) => c.charCodeAt(0) & 31));
  const p = polymod(hrpx.concat(words, [0, 0, 0, 0, 0, 0])) ^ 0x2bc830a3;
  return hrp + "1" + words.concat([0, 1, 2, 3, 4, 5].map((i) => (p >>> (5 * (5 - i))) & 31)).map((w) => CHARSET[w]).join("");
}
const addressOf = (lock) =>
  bech32m("ckt", Buffer.concat([Buffer.from([0]), Buffer.from(lock.code_hash.slice(2), "hex"), Buffer.from([lock.hash_type === "type" ? 1 : 0]), Buffer.from(lock.args.slice(2), "hex")]));

const ckbRpc = readFileSync(new URL("../infra/nodes/paymaster/config.yml", import.meta.url), "utf8").match(/rpc_url:\s*"?([^"\s]+)/)[1];
async function onChain(lock) {
  const r = await fetch(ckbRpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "get_cells_capacity", params: [{ script: lock, script_type: "lock" }] }),
  });
  return BigInt((await r.json()).result?.capacity ?? "0x0");
}

const pm = await fiber.nodeInfo(PM);
const si = await fiber.nodeInfo(SI);
const siOnChain = await onChain(si.default_funding_lock_script);
say(`stand-in node ${si.pubkey} — ${siOnChain / CKB} CKB on chain`);

const channelsWithStandin = async () => (await fiber.listChannels(PM, { include_closed: true })).channels.filter((c) => c.pubkey === si.pubkey);
let ready = (await channelsWithStandin()).find((c) => c.state?.state_name === "ChannelReady");
if (!ready && siOnChain < 110n * CKB) {
  console.log(`\nThe stand-in needs ~110 CKB of its own to accept a channel. Fund this testnet address,\nthen run this again:\n  ${addressOf(si.default_funding_lock_script)}\n  (https://faucet.nervos.org)`);
  process.exit(2);
}

// 1. channel paymaster → stand-in
if (!ready) {
  const addr = readFileSync(`${homedir()}/.araknet-nodes/standin/fnn.log`, "utf8").match(/\/ip4\/127\.0\.0\.1\/tcp\/8231\/p2p\/\w+/g)?.at(-1);
  await fiber.connectPeer(PM, addr).catch(() => {});
  await fiber.sleep(2000);
  const t0 = Date.now();
  for (let i = 0; ; i++) {
    try {
      await fiber.rpc(PM, "open_channel", [{ pubkey: si.pubkey, funding_amount: "0x" + FUNDING.toString(16), public: false }]);
      break;
    } catch (e) {
      if (i >= 10) throw e;
      await fiber.sleep(2000);
    }
  }
  while (Date.now() - t0 < 8 * 60_000 && !(ready = (await channelsWithStandin()).find((c) => c.state?.state_name === "ChannelReady")))
    await fiber.sleep(3000);
  if (!ready) throw new Error("channel to the stand-in not ready within 8 minutes — check ~/.araknet-nodes/standin/fnn.log");
  say(`channel opened in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}
await fiber.sleep(4000); // let the backend's watcher see it ready
say(`channel ${ready.channel_id}, funding outpoint ${JSON.stringify(ready.channel_outpoint)}, paymaster side ${BigInt(ready.local_balance)} shannons`);

const books = async (label) => {
  const r = await get("/api/reconcile");
  say(`books ${label}: balanced=${r.balanced} (internal ${r.balancedInternal}, outside ${r.outside.balanced}; outside delta ${r.outside.channels.paymaster.delta} = expected ${r.outside.channels.paymaster.expected})`);
  return r;
};
await books("before");

// 2. take your balance with you
const payoutUser = `ways-payout-${Date.now().toString(36)}`;
await post("/api/topup", { userId: payoutUser, answers: 5 });
const theirs = await fiber.newInvoice(SI, { amountShannons: 3n * 10_000_000n, description: "my Araknet balance", preimage: "0x" + randomBytes(32).toString("hex"), expirySecs: 3600 });
let t = Date.now();
const out = await post("/api/cashout", { userId: payoutUser, invoice: theirs.invoice_address });
say(`payout to the stand-in's invoice: HTTP ${out.status} in ${Date.now() - t} ms — ${JSON.stringify(out.body)}`);

// 3. pay with your own Fiber wallet
const walletUser = `ways-wallet-${Date.now().toString(36)}`;
const inv = (await post("/api/wallet/invoice", { userId: walletUser, answers: 2 })).body;
t = Date.now();
await fiber.sendPayment(SI, inv.invoice);
let status;
for (let i = 0; i < 100; i++) {
  status = await get(`/api/wallet/invoice/${inv.paymentHash}?userId=${walletUser}`);
  if (status.status !== "waiting") break;
  await fiber.sleep(150);
}
say(`stand-in paid a wallet invoice for 2 answers (${inv.paymentHash}): ${status.status} in ${Date.now() - t} ms, answers credited ${status.answersLeft}`);

// 4. outside reseller by keysend
const path = new URL("../backend/resellers.local.json", import.meta.url);
const list = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : [];
if (!list.some((r) => r.pubkey === si.pubkey)) {
  list.push({ code: "standin-test", name: "Stand-in node (ours, for testing)", pubkey: si.pubkey });
  writeFileSync(path, JSON.stringify(list, null, 2) + "\n");
}
const code = list.find((r) => r.pubkey === si.pubkey).code;
const refUser = `ways-ref-${Date.now().toString(36)}`;
await post("/api/referral", { userId: refUser, code });
await post("/api/topup", { userId: refUser, answers: 1 });
t = Date.now();
const ask = await post("/api/ask", { userId: refUser, sessionId: refUser, messageN: 1, question: "In one sentence, what does a reseller earn on Araknet?" });
await fiber.sleep(1000);
const row = (await get(`/api/receipts?userId=${refUser}`)).receipts.find((r) => r.role === "commission_ext");
say(`referred user's answer: HTTP ${ask.status}, answer settled in ${ask.body.receipt?.latencyMs} ms; commission keysend ${row?.status} ${row?.amount_shannons} shannons, hash ${row?.payment_hash}`);

const after = await books("after");
const day = new Date().toISOString().slice(0, 10);
writeFileSync(
  new URL("../evidence/ways-into-ckb.md", import.meta.url),
  `# Ways into CKB — live run (${day})\n\nscripts/ways-into-ckb-live.mjs against the running backend, the three Araknet nodes and a fourth\nfnn node standing in for someone else's node (infra/run-standin-node.sh). CKB testnet.\n\n\`\`\`\n${log.join("\n")}\n\`\`\`\n\nPaymaster node ${pm.pubkey}. Books balanced after: ${after.balanced}.\n`,
);
console.log("\nwrote evidence/ways-into-ckb.md");
