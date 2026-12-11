// Gate 2 topology: connect peers and open the three private channels, then record the
// channel-balance baseline that reconciliation measures deltas against.
//   paymaster → service   (pays per answer)        — FUND_ANSWERS CKB
//   paymaster → reseller  (pays commissions)       — FUND_COMMISSIONS CKB
//   service   → paymaster (refund liquidity)       — FUND_REFUNDS CKB
// Private direct channels route locally without gossip. Funding needs ~4 confirmations
// (1–3 min). Re-running against a used ledger resets the baseline: start with a fresh DB.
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
const P2P = {
  paymaster: process.env.FIBER_PAYMASTER_P2P || "/ip4/127.0.0.1/tcp/8228",
  service: process.env.FIBER_SERVICE_P2P || "/ip4/127.0.0.1/tcp/8229",
  reseller: process.env.FIBER_RESELLER_P2P || "/ip4/127.0.0.1/tcp/8230",
};

async function readyCount(node) {
  const { channels = [] } = await fiber.listChannels(node);
  return channels.filter((c) => c.state?.state_name === "ChannelReady").length;
}

async function channelSum(node) {
  const { channels = [] } = await fiber.listChannels(node);
  return channels
    .filter((c) => c.state?.state_name === "ChannelReady")
    .reduce((s, c) => s + BigInt(c.local_balance), 0n);
}

async function waitReady(name, node, want) {
  const deadline = Date.now() + 5 * 60_000;
  while (Date.now() < deadline) {
    const n = await readyCount(node);
    if (n >= want) return n;
    await fiber.sleep(3000);
  }
  throw new Error(`${name}: fewer than ${want} ChannelReady channels after 5 min (funding needs ~4 confirmations)`);
}

const info = {};
for (const name of ["paymaster", "service", "reseller"]) {
  info[name] = await fiber.nodeInfo(config.nodes[name]);
  console.error(`${name}: pubkey ${info[name].pubkey.slice(0, 16)}… (${info[name].version})`);
}
// node_info.addresses carries full multiaddrs (…/p2p/<peer_id>); rewrite wildcard binds
// to the configured host:port so localhost/VPS nodes can dial each other.
function addr(name) {
  if (peers[name]) return peers[name];
  const a = info[name].addresses?.find((x) => x.includes("/p2p/"));
  if (!a) return null;
  const peerId = a.slice(a.indexOf("/p2p/"));
  return a.includes("/ip4/0.0.0.0/") ? P2P[name] + peerId : a;
}

for (const [from, to] of [["paymaster", "service"], ["paymaster", "reseller"], ["service", "paymaster"]]) {
  const target = addr(to);
  await (target
    ? fiber.connectPeer(config.nodes[from], target)
    : fiber.rpc(config.nodes[from], "connect_peer", [{ pubkey: info[to].pubkey }])
  ).catch((e) => console.error(`connect ${from}→${to}: ${e.message} (may already be connected)`));
}
await fiber.sleep(1500);

const want = { paymaster: 2, service: 2, reseller: 1 };
if ((await readyCount(config.nodes.paymaster)) >= 2 && (await readyCount(config.nodes.service)) >= 2) {
  console.error("channels already open — refreshing baseline only");
} else {
  await fiber.openChannel(config.nodes.paymaster, info.service.pubkey, FUND.answers);
  await fiber.openChannel(config.nodes.paymaster, info.reseller.pubkey, FUND.commissions);
  await fiber.openChannel(config.nodes.service, info.paymaster.pubkey, FUND.refunds);
  console.error("channels opening — waiting for ChannelReady (1–3 min)…");
}
for (const [name, n] of Object.entries(want)) await waitReady(name, config.nodes[name], n);

const baseline = {
  recorded_at: new Date().toISOString(),
  paymaster: (await channelSum(config.nodes.paymaster)).toString(),
  service: (await channelSum(config.nodes.service)).toString(),
  reseller: (await channelSum(config.nodes.reseller)).toString(),
};
mkdirSync(new URL("../infra", import.meta.url), { recursive: true });
writeFileSync(new URL("../infra/channel-baseline.json", import.meta.url), JSON.stringify(baseline, null, 2) + "\n");
console.log(JSON.stringify({ ok: true, baseline }));
