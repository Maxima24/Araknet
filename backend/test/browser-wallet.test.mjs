// Fiber wallets in a browser (Amendment 4): where they find our node, and whether the paymaster
// has room for one more channel. The nodes and the CKB RPC are small scripted JSON-RPC servers on
// this machine, so the paymaster's on-chain balance and its channels can be set per test.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const hex = (n) => "0x" + BigInt(n).toString(16);
const CKB = 100_000_000n;
const KEYS = { paymaster: "02" + "a1".repeat(32), service: "03" + "b2".repeat(32), reseller: "02" + "c3".repeat(32) };
const LOCK = { code_hash: "0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8", hash_type: "type", args: "0x" + "11".repeat(20) };

function jsonRpcServer(methods) {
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
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` })));
}

const st = { channels: [], onChain: 0n, ckbDown: false, ourShare: 100n * CKB };
const nodes = {};
for (const role of ["paymaster", "service", "reseller"]) {
  nodes[role] = await jsonRpcServer({
    node_info: () => ({
      pubkey: KEYS[role],
      node_name: `araknet-${role}`,
      auto_accept_channel_ckb_funding_amount: hex(st.ourShare),
      open_channel_auto_accept_min_ckb_funding_amount: hex(100n * CKB),
      default_funding_lock_script: LOCK,
    }),
    list_channels: () => ({ channels: role === "paymaster" ? st.channels : [] }),
  });
}
const ckb = await jsonRpcServer({
  get_cells_capacity: ([q]) => {
    if (st.ckbDown) throw new Error("indexer unavailable");
    assert.deepEqual(q.script, LOCK);
    return { capacity: hex(st.onChain), block_number: "0x1" };
  },
});

const dir = mkdtempSync(join(tmpdir(), "araknet-browser-wallet-"));
process.env.ARAKNET_DB = join(dir, "test.db");
process.env.ARAKNET_LLM_STORE = join(dir, "llm.json");
process.env.ARAKNET_RESELLERS = join(dir, "resellers.json");
process.env.ARAKNET_BASELINE = join(dir, "baseline.json");
process.env.FIBER_PAYMASTER_RPC = nodes.paymaster.url;
process.env.FIBER_SERVICE_RPC = nodes.service.url;
process.env.FIBER_RESELLER_RPC = nodes.reseller.url;
process.env.CKB_RPC_URL = ckb.url;
process.env.OUTSIDE_CHANNEL_CAP = "5";
process.env.PUBLIC_NODE_ADDRESS = "/ip4/203.0.113.7/tcp/8228/p2p/QmTest";
process.env.PUBLIC_WSS_ADDRESS = "/dns4/fiber.203-0-113-7.sslip.io/tcp/443/wss/p2p/QmTest";
writeFileSync(process.env.ARAKNET_RESELLERS, "[]");
writeFileSync(process.env.ARAKNET_BASELINE, JSON.stringify({ paymaster: "0", service: "0", reseller: "0" }));
const billing = await import("../src/billing.js");

let clock = Date.now();
const fresh = () => (clock += 60_000); // past the 30-second cache
const channel = (pubkey, state = "ChannelReady") => ({ channel_id: "0x" + Math.random().toString(16).slice(2).padEnd(64, "0"), pubkey, state: { state_name: state }, local_balance: hex(100n * CKB) });

test("best case: a browser wallet learns our key, our wss address and how many channels fit", async () => {
  st.channels = [channel(KEYS.service), channel(KEYS.reseller)]; // our own channels don't use the room
  st.onChain = 800n * CKB; // keep 300, then 100 per channel: 5 fit
  st.ckbDown = false;
  const n = await billing.walletNode(fresh());
  assert.equal(n.pubkey, KEYS.paymaster);
  assert.equal(n.wssAddress, process.env.PUBLIC_WSS_ADDRESS);
  assert.equal(n.nodeAddress, process.env.PUBLIC_NODE_ADDRESS);
  assert.equal(n.channelSlotsLeft, 5);
  assert.equal(n.minChannelCkb, 100);
});

test("worst case: when the paymaster can't fund its side of another channel, there is no room", async () => {
  st.channels = [];
  st.onChain = 399n * CKB; // 99 above what it keeps: not enough for one more 100 CKB share
  assert.equal((await billing.walletNode(fresh())).channelSlotsLeft, 0);
});

test("worst case: outside channels already open count against the cap; closed ones don't", async () => {
  st.onChain = 10_000n * CKB;
  st.channels = [channel("03" + "d4".repeat(32)), channel("02" + "e5".repeat(32), "AwaitingChannelReady"), channel("03" + "f6".repeat(32), "Closed"), channel(KEYS.service)];
  assert.equal((await billing.walletNode(fresh())).channelSlotsLeft, 3); // cap 5, two outside channels open
  st.channels.push(channel("02" + "07".repeat(32)), channel("02" + "08".repeat(32)), channel("02" + "09".repeat(32)));
  assert.equal((await billing.walletNode(fresh())).channelSlotsLeft, 0);
});

test("worst case: if the CKB RPC is down, the cap alone decides; if auto-accept is off, nothing fits", async () => {
  st.channels = [];
  st.ckbDown = true;
  assert.equal((await billing.walletNode(fresh())).channelSlotsLeft, 5);
  st.ckbDown = false;
  st.ourShare = 0n;
  assert.equal((await billing.walletNode(fresh())).channelSlotsLeft, 0);
  st.ourShare = 100n * CKB;
});

test.after(() => {
  for (const n of Object.values(nodes)) n.server.close();
  ckb.server.close();
});
