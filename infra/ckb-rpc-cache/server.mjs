// CKB JSON-RPC for Araknet's Fiber nodes and the browser wallet, in front of public CKB nodes.
//
// A channel opening is a chain of about 60 calls made one after another (both sides balance the
// funding transaction, then sign it), and each call to a public node takes 0.2-0.3 s from the
// server. This answers what it safely can from memory and forwards the rest:
// - the genesis block, 2.3 MB, which Fiber (fnn v0.10.1, fiber-js 0.10.1) downloads every time it
//   builds a funding transaction (crates/fiber-lib/src/ckb/funding/funding_tx.rs:
//   get_block_by_number(0)); it took 2-8 s from the server and about 2.7 s from a browser;
// - facts that never change: the consensus parameters, an epoch once it exists, and a
//   transaction committed at least CONFIRMED_DEPTH blocks deep;
// - the chain tip (get_tip_header, get_tip_block_number, get_indexer_tip), which this refreshes
//   itself every TIP_POLL_MS. An answer is at most about a second old; Fiber counts
//   confirmations as tip.saturating_sub(block) >= n (ckb/tx_tracing_actor.rs), so an older tip
//   can only make it wait a moment longer, never count a confirmation early.
// Everything else (cells, live cells, unconfirmed transactions, sending) goes to the first public
// node that answers, over kept-open connections; the next one is tried only if it can't be reached.
//
// Listens on 127.0.0.1 only: the nodes call it directly, browsers reach it through Caddy at
// /ckb-rpc. No dependencies. Run: node server.mjs  (PORT, HOST, CKB_UPSTREAMS to override).
import http from "node:http";
import https from "node:https";
import { createHash } from "node:crypto";

const PORT = Number(process.env.PORT || 8124);
const HOST = process.env.HOST || "127.0.0.1";
// testnet.ckb.dev answered in about 0.20 s from the server, testnet.ckbapp.dev (Fiber's default) in 0.28 s
const UPSTREAMS = (process.env.CKB_UPSTREAMS || "https://testnet.ckb.dev/,https://testnet.ckbapp.dev/")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)
  .map((s) => new URL(s));
const MAX_BODY = 2 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 30_000;
const CONFIRMED_DEPTH = 24n; // blocks; a reorganisation this deep doesn't happen in practice
const TIP_POLL_MS = 1000;
const TIP_FRESH_MS = 3000; // older than this (the poll is failing): forward tip calls instead
const MAX_TRANSACTIONS = 5000;
// browsers come through Caddy (X-Forwarded-For); a wallet polls about once a second
const PER_CLIENT_PER_MINUTE = 1200;

const agents = new Map(
  UPSTREAMS.map((u) => [u.href, new (u.protocol === "https:" ? https : http).Agent({ keepAlive: true, maxSockets: 32 })]),
);

function post(upstream, body) {
  return new Promise((resolve, reject) => {
    const req = (upstream.protocol === "https:" ? https : http).request(
      upstream,
      {
        method: "POST",
        agent: agents.get(upstream.href),
        timeout: UPSTREAM_TIMEOUT_MS,
        headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body), "user-agent": "araknet-ckb-rpc/1" },
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode ?? 502, body: Buffer.concat(chunks) }));
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("upstream timed out")));
    req.on("error", reject);
    req.end(body);
  });
}

// The first public node that answers. A failed send_transaction is not repeated elsewhere: the
// first node may have taken it.
async function forward(body, method) {
  let last;
  for (const u of method === "send_transaction" ? UPSTREAMS.slice(0, 1) : UPSTREAMS) {
    try {
      const r = await post(u, body);
      if (r.status < 500 && r.status !== 429) return r;
      last = new Error(`${u.host} answered ${r.status}`);
    } catch (e) {
      last = new Error(`${u.host}: ${e.message}`);
    }
  }
  throw last;
}

// a call's answer as {result} (JSON text) or {error} (JSON text of the RPC error)
async function ask(method, params) {
  const r = await forward(JSON.stringify({ id: 0, jsonrpc: "2.0", method, params }), method);
  let parsed;
  try {
    parsed = JSON.parse(r.body.toString("utf8"));
  } catch {
    throw new Error(`upstream answered ${r.status} without JSON`);
  }
  if (parsed?.error) return { error: JSON.stringify(parsed.error) };
  if (!parsed || !("result" in parsed)) throw new Error(`upstream answered ${r.status} without a result`);
  return { result: JSON.stringify(parsed.result), value: parsed.result };
}

// ---------------------------------------------------------------- the chain tip, refreshed here
const tip = { header: null, headerAt: 0, number: 0n, indexer: null, indexerAt: 0 };
function sawTipNumber(n) {
  try {
    const b = BigInt(n);
    if (b > tip.number) tip.number = b;
  } catch {}
}
async function pollTip() {
  const [h, ix] = await Promise.allSettled([ask("get_tip_header", []), ask("get_indexer_tip", [])]);
  const now = Date.now();
  if (h.status === "fulfilled" && h.value.value?.number) {
    tip.header = h.value;
    tip.headerAt = now;
    sawTipNumber(h.value.value.number);
  }
  if (ix.status === "fulfilled" && ix.value.value?.block_number) {
    tip.indexer = ix.value;
    tip.indexerAt = now;
  }
}
function tipAnswer(method) {
  const now = Date.now();
  if (method === "get_indexer_tip") return tip.indexer && now - tip.indexerAt < TIP_FRESH_MS ? tip.indexer.result : null;
  if (!tip.header || now - tip.headerAt >= TIP_FRESH_MS) return null;
  return method === "get_tip_header" ? tip.header.result : JSON.stringify(tip.header.value.number);
}

// ---------------------------------------------------------------- answers that never change
// key → promise of {result} or {error}; one request per key, shared by everyone who asks meanwhile
const kept = new Map();
const deepCommitted = (v) => {
  const s = v?.tx_status;
  if (s?.status !== "committed" || !s.block_number) return false;
  try {
    return tip.number - BigInt(s.block_number) >= CONFIRMED_DEPTH;
  } catch {
    return false;
  }
};
function keepRule(call) {
  const p = call.params ?? [];
  if (!Array.isArray(p)) return null;
  switch (call.method) {
    case "get_block_by_number": // the genesis block only
      return /^0x0+$/.test(String(p[0])) ? (v) => v != null : null;
    case "get_consensus":
    case "get_epoch_by_number": // null (an epoch not reached yet) is not kept
      return (v) => v != null;
    case "get_transaction":
      return deepCommitted;
    default:
      return null;
  }
}
function keptAnswer(call, keep) {
  const params = call.params ?? [];
  const key = `${call.method} ${JSON.stringify(params)}`;
  const had = kept.get(key);
  if (had) return { p: had, fromMemory: true };
  const p = ask(call.method, params);
  kept.set(key, p);
  p.then(
    (a) => {
      if (a.error !== undefined || !keep(a.value)) kept.delete(key);
    },
    () => kept.delete(key),
  );
  if (kept.size > MAX_TRANSACTIONS) {
    for (const k of kept.keys()) {
      if (k.startsWith("get_transaction ")) {
        kept.delete(k);
        break;
      }
    }
  }
  return { p, fromMemory: false };
}

// ---------------------------------------------------------------- the last calls, for timing
// When, browser or node, method, how long, from memory or not, and a short hash of the params that
// shows repeated calls without keeping their contents: about 10 minutes of four nodes checking the
// chain every second. GET /recent on 127.0.0.1 only (Caddy routes nothing but /ckb-rpc here).
const recent = [];
function note(entry) {
  recent.push(entry);
  if (recent.length > 5000) recent.shift();
}
const paramsTag = (call) =>
  createHash("sha256").update(JSON.stringify(Array.isArray(call) ? call.map((c) => c?.params) : call?.params)).digest("hex").slice(0, 8);

const windows = new Map();
function allowed(client) {
  const now = Date.now();
  const w = windows.get(client);
  if (!w || now - w.start > 60_000) {
    windows.set(client, { start: now, count: 1 });
    if (windows.size > 10_000) windows.clear();
    return true;
  }
  return ++w.count <= PER_CLIENT_PER_MINUTE;
}

const json = (res, status, text) => {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(text);
};
const rpcError = (id, message) => JSON.stringify({ jsonrpc: "2.0", id: id ?? null, error: { code: -32000, message } });
const reply = (id, a) =>
  a.error !== undefined
    ? `{"jsonrpc":"2.0","error":${a.error},"id":${JSON.stringify(id ?? null)}}`
    : `{"jsonrpc":"2.0","result":${a.result},"id":${JSON.stringify(id ?? null)}}`;

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url?.endsWith("/recent")) return json(res, 200, JSON.stringify(recent));
  if (req.method === "GET" && req.url?.endsWith("/health")) {
    return json(
      res,
      200,
      JSON.stringify({
        ok: true,
        upstreams: UPSTREAMS.map((u) => u.origin),
        genesisCached: [...kept.keys()].some((k) => k.startsWith("get_block_by_number ")),
        tip: tip.number.toString(),
        tipAgeMs: tip.headerAt ? Date.now() - tip.headerAt : null,
        kept: kept.size,
      }),
    );
  }
  if (req.method !== "POST") return json(res, 405, rpcError(null, "POST a JSON-RPC call"));
  const client = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() || req.socket.remoteAddress || "?";
  if (!allowed(client)) return json(res, 429, rpcError(null, "too many calls; try again in a minute"));

  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) return json(res, 413, rpcError(null, "request too large"));
    chunks.push(c);
  }
  const body = Buffer.concat(chunks).toString("utf8");
  let call;
  try {
    call = JSON.parse(body);
  } catch {
    return json(res, 400, rpcError(null, "not JSON"));
  }
  const started = Date.now();
  const single = call && !Array.isArray(call) && typeof call.method === "string";
  const method = Array.isArray(call) ? `batch(${call.map((c) => c?.method).join(",")})` : String(call?.method);
  const who = req.headers["x-forwarded-for"] ? "browser" : "node";
  const tag = paramsTag(call);
  const done = (fromMemory) => note({ at: new Date(started).toISOString(), who, method, tag, ms: Date.now() - started, ...(fromMemory ? { cached: true } : {}) });
  try {
    if (single && ["get_tip_header", "get_tip_block_number", "get_indexer_tip"].includes(method) && !(call.params ?? []).length) {
      const result = tipAnswer(method);
      if (result) {
        done(true);
        return json(res, 200, reply(call.id, { result }));
      }
    }
    const keep = single ? keepRule(call) : null;
    if (keep) {
      const { p, fromMemory } = keptAnswer(call, keep);
      const a = await p;
      done(fromMemory);
      return json(res, 200, reply(call.id, a));
    }
    const r = await forward(body, single ? method : "");
    done(false);
    if (single && method === "get_tip_block_number") {
      try {
        sawTipNumber(JSON.parse(r.body.toString("utf8")).result);
      } catch {}
    }
    res.writeHead(r.status, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(r.body);
  } catch (e) {
    json(res, 502, rpcError(Array.isArray(call) ? null : call?.id, `CKB node unreachable: ${e.message}`));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`ckb-rpc on ${HOST}:${PORT} → ${UPSTREAMS.map((u) => u.href).join(", ")}`);
  const loop = () => pollTip().finally(() => setTimeout(loop, TIP_POLL_MS));
  loop();
  // warm the cache, so even the first channel after a restart is fast
  keptAnswer({ method: "get_block_by_number", params: ["0x0"] }, (v) => v != null).p.then(
    () => console.log("genesis block cached"),
    (e) => console.log(`genesis not cached yet (${e.message}); the first call will fetch it`),
  );
});
