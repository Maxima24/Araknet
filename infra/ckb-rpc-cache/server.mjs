// CKB JSON-RPC for Araknet's Fiber nodes and the browser wallet, in front of a public CKB node.
//
// Fiber (fnn v0.10.1, fiber-js 0.10.1) downloads the genesis block, 2.3 MB, every time it builds a
// funding transaction (crates/fiber-lib/src/ckb/funding/funding_tx.rs: get_block_by_number(0)).
// It took 2-8 s from the server and about 2.7 s from a browser, on both sides of every channel
// opening. The genesis block never changes, so it is answered here from memory. Every other call
// is forwarded unchanged over kept-open connections, which also saves the TLS handshake a
// browser would otherwise make to the public node.
//
// Listens on 127.0.0.1 only: the nodes call it directly, browsers reach it through Caddy at
// /ckb-rpc. No dependencies. Run: node server.mjs  (PORT, HOST, CKB_UPSTREAM to override).
import http from "node:http";
import https from "node:https";
import { createHash } from "node:crypto";

const PORT = Number(process.env.PORT || 8124);
const HOST = process.env.HOST || "127.0.0.1";
const UPSTREAM = new URL(process.env.CKB_UPSTREAM || "https://testnet.ckbapp.dev/");
const MAX_BODY = 2 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 30_000;
// browsers come through Caddy (X-Forwarded-For); a wallet polls about once a second
const PER_CLIENT_PER_MINUTE = 1200;

const agent = new (UPSTREAM.protocol === "https:" ? https : http).Agent({ keepAlive: true, maxSockets: 32 });

function forward(body) {
  return new Promise((resolve, reject) => {
    const req = (UPSTREAM.protocol === "https:" ? https : http).request(
      UPSTREAM,
      {
        method: "POST",
        agent,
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

// genesis: a promise of the result's JSON text, keyed by the call's params (verbosity may differ)
const genesis = new Map();
const isGenesis = (call) =>
  call && !Array.isArray(call) && call.method === "get_block_by_number" && Array.isArray(call.params) && /^0x0+$/.test(String(call.params[0]));

// one download per key, shared by every caller that asks while it is under way
function genesisResult(params) {
  const key = JSON.stringify(params);
  if (!genesis.has(key)) {
    const p = forward(JSON.stringify({ id: 0, jsonrpc: "2.0", method: "get_block_by_number", params })).then((r) => {
      const parsed = JSON.parse(r.body.toString("utf8"));
      if (r.status !== 200 || !parsed.result) throw new Error(`upstream answered ${r.status}`);
      return JSON.stringify(parsed.result);
    });
    p.catch(() => genesis.delete(key)); // a failed download is tried again next time
    genesis.set(key, p);
  }
  return genesis.get(key);
}

// the last calls (when, browser or node, method, how long, and a short hash of the params that
// shows repeated calls without keeping their contents), for timing a channel opening: about 10
// minutes of four nodes checking the chain every second. GET /recent on 127.0.0.1 only (Caddy
// routes nothing but /ckb-rpc here).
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

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url?.endsWith("/recent")) return json(res, 200, JSON.stringify(recent));
  if (req.method === "GET" && req.url?.endsWith("/health")) {
    return json(res, 200, JSON.stringify({ ok: true, upstream: UPSTREAM.origin, genesisCached: genesis.size > 0 }));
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
  const method = Array.isArray(call) ? `batch(${call.map((c) => c?.method).join(",")})` : String(call?.method);
  const who = req.headers["x-forwarded-for"] ? "browser" : "node";
  const tag = paramsTag(call);
  try {
    if (isGenesis(call)) {
      const result = await genesisResult(call.params);
      note({ at: new Date(started).toISOString(), who, method, tag, ms: Date.now() - started, cached: true });
      return json(res, 200, `{"jsonrpc":"2.0","result":${result},"id":${JSON.stringify(call.id ?? null)}}`);
    }
    const r = await forward(body);
    note({ at: new Date(started).toISOString(), who, method, tag, ms: Date.now() - started });
    res.writeHead(r.status, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(r.body);
  } catch (e) {
    json(res, 502, rpcError(Array.isArray(call) ? null : call?.id, `CKB node unreachable: ${e.message}`));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`ckb-rpc on ${HOST}:${PORT} → ${UPSTREAM.href}`);
  // warm the cache, so even the first channel after a restart is fast
  genesisResult(["0x0"]).then(
    () => console.log("genesis block cached"),
    (e) => console.log(`genesis not cached yet (${e.message}); the first call will fetch it`),
  );
});
