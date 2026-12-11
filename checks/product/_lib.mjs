// Shared helpers for product checks. Deliberately independent of backend/src/* —
// checks verify external effects through the nodes and the HTTP API directly
// (AGENTS.md rule 2: truth comes from outside the app).
import { createHash } from "node:crypto";

export const API = process.env.ARAKNET_URL || "http://127.0.0.1:3001";
export const NODES = {
  paymaster: process.env.FIBER_PAYMASTER_RPC || "http://127.0.0.1:8227",
  service: process.env.FIBER_SERVICE_RPC || "http://127.0.0.1:8237",
  reseller: process.env.FIBER_RESELLER_RPC || "http://127.0.0.1:8247",
};

let id = 0;
export async function rpc(nodeUrl, method, params = [{}]) {
  const res = await fetch(nodeUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
  });
  const body = await res.json();
  if (body.error) throw new Error(`${method}: ${body.error.message}`);
  return body.result;
}

export async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

export const sha256hex = (s) => createHash("sha256").update(s).digest("hex");

export async function stackUp() {
  try {
    const health = await api("/api/health");
    return health.status === 200;
  } catch {
    return false;
  }
}

export async function channelBalances(nodeUrl) {
  const { channels = [] } = await rpc(nodeUrl, "list_channels", [{}]);
  return channels
    .filter((c) => c.state?.state_name === "ChannelReady")
    .map((c) => ({ channel_id: c.channel_id, local: BigInt(c.local_balance), remote: BigInt(c.remote_balance) }));
}

export const uid = () => "chk_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
