// Gate 2 topology: connect peers and open the three private channels, then record the
// channel-balance baseline that reconciliation measures deltas against.
//   paymaster → service   (pays per answer)        — FUND_ANSWERS CKB
//   paymaster → reseller  (pays commissions)       — FUND_COMMISSIONS CKB
//   service   → paymaster (refund liquidity)       — FUND_REFUNDS CKB
// Channels open SEQUENTIALLY, each waited to ChannelReady before the next: a fresh faucet
// wallet holds a single cell, so two concurrent funding txs from one wallet race and fail
// with "capacity not enough". Idempotent: counts existing channels per peer pair.
// Re-running against a used ledger resets the baseline: pair with a fresh DB.
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { config, SHANNONS_PER_CKB } from "../backend/src/config.js";
import * as fiber from "../backend/src/fiber.js";

// infra/peers.json: listen multiaddrs recorded by the node setup scripts (node_info hides
// them when announce_listening_addr is false, and pubkey-only connects fail on fresh nodes).
let peers = {};
try { peers = JSON.parse(readFileSync(new URL("../infra/peers.json", import.meta.url), "utf8")); } catch {}

const CKB = (n) => BigInt(n) * SHANNONS_PER_CKB;
const FUND = {
  answers: CKB(process.env.FUND_ANSWERS || 3000),
  commissions: CKB(process.env.FUND_COMMISSIONS || 1000),
  refunds: CKB(process.env.FUND_REFUNDS || 1000),
};

const info = {};
for (const name of ["paymaster", "service", "reseller"]) {
  info[name] = await fiber.nodeInfo(config.nodes[name]);
  console.error(`${name}: pubkey ${info[name].pubkey.slice(0, 16)}… (${info[name].version})`);
}

for (const [from, to] of [["paymaster", "service"], ["paymaster", "reseller"], ["service", "paymaster"]]) {
  const target = peers[to] ?? null;
  await (target
    ? fiber.connectPeer(config.nodes[from], target)
    : fiber.rpc(config.nodes[from], "connect_peer", [{ pubkey: info[to].pubkey }])
  ).catch((e) => console.error(`connect ${from}→${to}: ${e.message.slice(0, 80)} (may already be connected)`));
}
await fiber.sleep(1500);

async function channelsWith(nodeName, peerName, readyOnly = false) {
  const { channels = [] } = await fiber.listChannels(config.nodes[nodeName]);
  return channels.filter(
    (c) => c.pubkey === info[peerName].pubkey && (!readyOnly || c.state?.state_name === "ChannelReady"),
  );
}

// Peer Init handshake can lag connect_peer; retry opens 2 s apart (runbook F-001).
async function openWithRetry(node, pubkey, amount) {
  for (let i = 0; ; i++) {
    try {
      return await fiber.openChannel(node, pubkey, amount);
    } catch (e) {
      if (i >= 14) throw e;
      console.error(`open_channel retry ${i + 1}: ${e.message.slice(0, 90)}`);
      await fiber.sleep(2000);
    }
  }
}

// Ensure `wantCount` channels exist between from↔to as seen from `from`; open one if short,
// and wait until all are ChannelReady (funding needs ~4 confirmations, 1–3 min).
async function ensureChannel(from, to, amount, wantCount) {
  if ((await channelsWith(from, to)).length < wantCount) {
    console.error(`opening ${from}→${to} (${amount / SHANNONS_PER_CKB} CKB)…`);
    await openWithRetry(config.nodes[from], info[to].pubkey, amount);
  } else {
    console.error(`${from}↔${to}: channel already exists — skipping open`);
  }
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    if ((await channelsWith(from, to, true)).length >= wantCount) return;
    await fiber.sleep(3000);
  }
  throw new Error(`${from}→${to} not ChannelReady within 5 min — check node logs`);
}

await ensureChannel("paymaster", "reseller", FUND.commissions, 1);
await ensureChannel("paymaster", "service", FUND.answers, 1);
await ensureChannel("service", "paymaster", FUND.refunds, 2); // 2nd paymaster↔service channel

async function channelSum(node) {
  const { channels = [] } = await fiber.listChannels(node);
  return channels
    .filter((c) => c.state?.state_name === "ChannelReady")
    .reduce((s, c) => s + BigInt(c.local_balance), 0n);
}

const baseline = {
  recorded_at: new Date().toISOString(),
  paymaster: (await channelSum(config.nodes.paymaster)).toString(),
  service: (await channelSum(config.nodes.service)).toString(),
  reseller: (await channelSum(config.nodes.reseller)).toString(),
};
mkdirSync(new URL("../infra", import.meta.url), { recursive: true });
writeFileSync(new URL("../infra/channel-baseline.json", import.meta.url), JSON.stringify(baseline, null, 2) + "\n");
console.log(JSON.stringify({ ok: true, baseline }));
