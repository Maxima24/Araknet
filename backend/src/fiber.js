// Minimal JSON-RPC client for fnn v0.10.1.
// Runbook rules implemented here:
//  - single keep-alive connection per node (Agent),
//  - exponential backoff on HTTP 429 (issue #1742) — retryable, never fatal,
//  - poll get_payment at 50–100ms; settlement truth is Success/Paid only.

import http from "node:http";
import { config, toHexShannons } from "./config.js";

const agents = new Map(); // one keep-alive agent per node URL

function agentFor(url) {
  if (!agents.has(url)) agents.set(url, new http.Agent({ keepAlive: true, maxSockets: 8 }));
  return agents.get(url);
}

let rpcId = 0;

export async function rpc(nodeUrl, method, params = [{}]) {
  const body = JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params });
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await new Promise((resolve, reject) => {
      const req = http.request(
        nodeUrl,
        {
          method: "POST",
          agent: agentFor(nodeUrl),
          headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body) },
        },
        (r) => {
          let data = "";
          r.on("data", (c) => (data += c));
          r.on("end", () => resolve({ status: r.statusCode, data }));
        },
      );
      req.on("error", reject);
      req.end(body);
    });

    if (res.status === 429) {
      // #1742: RPC layer saturated. Back off and retry — the payment may still settle.
      await sleep(100 * 2 ** attempt);
      continue;
    }
    const parsed = JSON.parse(res.data);
    if (parsed.error) {
      const err = new Error(`${method}: ${parsed.error.message || JSON.stringify(parsed.error)}`);
      err.rpcError = parsed.error;
      throw err;
    }
    return parsed.result;
  }
  throw new Error(`${method}: still HTTP 429 after retries`);
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- Typed helpers (exact method/field names from the v0.10.1 RPC README) ---

export const nodeInfo = (node) => rpc(node, "node_info");

export const connectPeer = (node, address) => rpc(node, "connect_peer", [{ address }]);

export const openChannel = (node, peerPubkey, fundingShannons) =>
  rpc(node, "open_channel", [
    { pubkey: peerPubkey, funding_amount: toHexShannons(fundingShannons), public: false },
  ]);

export const listChannels = (node, opts = {}) => rpc(node, "list_channels", [opts]);

export async function waitChannelReady(node, { timeoutMs = 5 * 60_000 } = {}) {
  // Poll the PLAIN list and filter client-side (#1777/#1762).
  // Exact PascalCase "ChannelReady" — the all-caps flag string is a known stale-demo bug.
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { channels = [] } = await listChannels(node);
    const ready = channels.filter((c) => c.state?.state_name === "ChannelReady");
    if (ready.length > 0) return ready;
    await sleep(2000);
  }
  throw new Error("channel not ChannelReady within timeout (funding needs ~4 confirmations, 1–3 min)");
}

// preimage: 0x-prefixed 32-byte hex we generate app-side, so that
// sha256(preimage) == payment_hash is verifiable offline by scripts/verify.mjs.
export const newInvoice = (node, { amountShannons, description, preimage, expirySecs = 300 }) =>
  rpc(node, "new_invoice", [
    {
      amount: toHexShannons(amountShannons),
      currency: "Fibt",
      description,
      expiry: toHexShannons(expirySecs),
      payment_preimage: preimage,
      hash_algorithm: "sha256", // default is ckb_hash; sha256 keeps receipts verifiable with any tool
      // final_expiry_delta deliberately omitted (runbook §3.8: defaults are valid).
    },
  ]);

export const sendPayment = (node, invoiceAddress) =>
  // u64 params are hex strings in this RPC (a bare JSON number is "Invalid params")
  rpc(node, "send_payment", [{ invoice: invoiceAddress, timeout: toHexShannons(config.paymentTimeoutSecs) }]);

// Keysend: no invoice; the paying node makes the preimage, and the hash comes back in the result
// (fnn refuses a payment_hash together with keysend).
export const sendKeysend = (node, targetPubkey, amountShannons) =>
  rpc(node, "send_payment", [
    {
      target_pubkey: targetPubkey,
      amount: toHexShannons(amountShannons),
      keysend: true,
      timeout: toHexShannons(config.paymentTimeoutSecs),
    },
  ]);

export const parseInvoice = (node, invoice) => rpc(node, "parse_invoice", [{ invoice }]);

export const cancelInvoice = (node, paymentHash) => rpc(node, "cancel_invoice", [{ payment_hash: paymentHash }]);

export const listPeers = (node) => rpc(node, "list_peers");

export const getPayment = (node, paymentHash) => rpc(node, "get_payment", [{ payment_hash: paymentHash }]);

export const getInvoice = (node, paymentHash) => rpc(node, "get_invoice", [{ payment_hash: paymentHash }]);

// Poll payer-side until terminal. Settlement truth: "Success" | "Failed" only.
export async function awaitPaymentSettled(payerNode, paymentHash) {
  const deadline = Date.now() + config.pollDeadlineMs;
  while (Date.now() < deadline) {
    const p = await getPayment(payerNode, paymentHash);
    if (p.status === "Success" || p.status === "Failed") return p;
    await sleep(config.pollIntervalMs);
  }
  return { status: "TimedOut", payment_hash: paymentHash };
}
