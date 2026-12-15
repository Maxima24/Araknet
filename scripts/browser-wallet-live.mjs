// Live run of the Fiber wallet in a browser (/wallet) on the HOSTED site, in headless Chrome.
// The page runs a real Fiber node (fiber-js 0.10.1, WASM) that reaches Araknet's paymaster over
// secure WebSocket. This script clicks what a person would click, and checks each step from
// outside the page: Araknet's public API, CKB testnet, and the page's own node.
//   1. create the wallet, then wait for testnet CKB at its address (from any CKB wallet or the faucet)
//   2. open a channel to Araknet's node, and wait until it is ready on chain
//   3. buy 10 answers from the channel: Araknet credits them
//   4. send 5 answers back into the channel
//   5. close the channel: the wallet's side returns to its address on chain
// The books (public /api/reconcile) must balance before and after. Writes evidence/browser-wallet.md
// and screenshots in evidence/browser-wallet/.
//   node scripts/browser-wallet-live.mjs     (site from evidence/links.json or ARAKNET_URL; CHROME=… for another Chrome)
// HOLD_MINUTES=10 keeps the channel open that long before closing, checking every 30 s that the
// page's node is still connected to Araknet's node, then buys once more. NO_EVIDENCE=1 writes nothing.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const links = JSON.parse(readFileSync(new URL("../evidence/links.json", import.meta.url), "utf8"));
const SITE = (process.env.ARAKNET_URL || links.demo_url).replace(/\/$/, "");
const CKB_RPC = process.env.CKB_RPC_URL || "https://testnet.ckbapp.dev/";
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9450 + Math.floor(Math.random() * 100);
const SHOTS = new URL("../evidence/browser-wallet/", import.meta.url);
const EXPLORER = "https://testnet.explorer.nervos.org/transaction/";
const PRICE = 10_000_000n;
const log = [];
const say = (line) => (console.log(line), log.push(line));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ckb = (s) => `${Number(BigInt(s)) / 1e8} CKB`;
const api = async (path) => (await fetch(SITE + path)).json();
const ckbRpc = async (method, params) => {
  const r = await (await fetch(CKB_RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json();
  if (r.error) throw new Error(`${method}: ${JSON.stringify(r.error)}`);
  return r.result;
};
const books = async (label) => {
  const r = await api("/api/reconcile");
  say(`books ${label}: balanced=${r.balanced} (internal ${r.balancedInternal}, outside ${r.outside?.balanced}); outside totals: in ${r.outside?.walletIn}, out ${r.outside?.walletOut} shannons`);
  if (!r.balanced) throw new Error(`books not balanced ${label}`);
};

// ---------------------------------------------------------------- headless Chrome over CDP
mkdirSync(SHOTS, { recursive: true });
const profile = process.env.PROFILE_DIR || mkdtempSync(join(tmpdir(), "araknet-wallet-"));
const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
process.on("exit", () => chrome.kill());
let targets = null;
for (let i = 0; i < 50 && !targets; i++) {
  await sleep(200);
  targets = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json()).catch(() => null);
}
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
let nextId = 0;
const pending = new Map();
const listeners = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
  } else if (m.method) listeners.forEach((l) => l(m));
};
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++nextId; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
const waitFor = async (expression, ms, what) => {
  const t = Date.now();
  while (Date.now() - t < ms) {
    if (await evaluate(expression).catch(() => false)) return Date.now() - t;
    await sleep(250);
  }
  throw new Error(`timed out after ${ms / 1000} s waiting for ${what}`);
};
const hasText = (t) => `document.body.innerText.includes(${JSON.stringify(t)})`;
const clickButton = (startsWith) =>
  evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(e=>e.textContent.trim().startsWith(${JSON.stringify(startsWith)})&&!e.disabled);if(!b)return false;b.click();return true})()`);
const shot = async (name) => {
  if (process.env.NO_EVIDENCE) return;
  const r = await send("Page.captureScreenshot", { format: "png" });
  writeFileSync(new URL(name, SHOTS), Buffer.from(r.data, "base64"));
};
// the page's own Fiber node: the one instance of fiber-js's Fiber class in the page
const onNode = async (body) => {
  const proto = await send("Runtime.evaluate", { expression: `import("/vendor/fiber-js?v=0.10.1").then(m=>m.Fiber.prototype)`, awaitPromise: true });
  const found = await send("Runtime.queryObjects", { prototypeObjectId: proto.result.objectId });
  const r = await send("Runtime.callFunctionOn", { objectId: found.objects.objectId, functionDeclaration: `async function(){ const f=this[0]; ${body} }`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
};
// what the page sends (to check the keys never leave it) and Araknet's replies to its payments
const sent = [];
const replies = [];
const bodies = new Map();
listeners.push(async (m) => {
  if (m.method === "Network.requestWillBeSent") sent.push(m.params.request.url + " " + (m.params.request.postData || ""));
  if (m.method === "Network.webSocketFrameSent") sent.push(m.params.response.payloadData);
  if (m.method === "Network.responseReceived" && /\/api\/(wallet\/invoice|cashout)$/.test(m.params.response.url)) bodies.set(m.params.requestId, m.params.response.url);
  if (m.method === "Network.loadingFinished" && bodies.has(m.params.requestId)) {
    const url = bodies.get(m.params.requestId);
    bodies.delete(m.params.requestId);
    const b = await send("Network.getResponseBody", { requestId: m.params.requestId }).catch(() => null);
    if (b) replies.push({ path: new URL(url).pathname, body: JSON.parse(b.body) });
  }
});
await send("Network.enable");
await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
let userId = `u_bw${Date.now().toString(36)}`;
await send("Page.addScriptToEvaluateOnNewDocument", { source: `try{if(!localStorage.getItem("araknetUser"))localStorage.setItem("araknetUser",${JSON.stringify(userId)})}catch{}` });

// ---------------------------------------------------------------- 1. create and fund
say(`# Fiber wallet in a browser, live against ${SITE}`);
say(`run: ${new Date().toISOString()}; headless Chrome; Araknet user ${userId}`);
await books("before");
await send("Page.navigate", { url: SITE + "/wallet" });
await waitFor(`${hasText("Create a Fiber wallet in this browser")} || ${hasText("Your node")}`, 60_000, "the wallet page");
userId = (await evaluate(`localStorage.getItem("araknetUser")`)) || userId; // a reused profile keeps its own user
say(`page is cross-origin isolated (needed for the WASM node): ${await evaluate("self.crossOriginIsolated")}`);
let t0 = Date.now();
await clickButton("Create a Fiber wallet in this browser");
await waitFor(hasText("CKB testnet address"), 120_000, "the node to start");
const started = Date.now() - t0;
await waitFor(`document.querySelector('.walletstrip')?.innerText.includes("connected") && !document.querySelector('.walletstrip')?.innerText.includes("connecting")`, 90_000, "a connection to Araknet's node");
const node = await onNode(`const i=await f.nodeInfo(); const p=await f.listPeers(); return {pubkey:i.pubkey, version:i.version, lock:i.default_funding_lock_script, peers:(p.peers||[]).map(x=>x.pubkey)}`);
const address = await evaluate(`document.querySelector('textarea[aria-label="Wallet CKB testnet address"]').value`);
const araknetNode = await api("/api/wallet/node");
say(`the page started its own Fiber node in ${(started / 1000).toFixed(1)} s and connected to Araknet's node over ${araknetNode.wssAddress} in ${((Date.now() - t0) / 1000).toFixed(1)} s; browser node ${node.pubkey}, fiber-js ${node.version}`);
say(`wallet address ${address}`);
await shot("1-created.png");
const lock = { code_hash: node.lock.code_hash, hash_type: node.lock.hash_type, args: node.lock.args };
const onChain = async () => BigInt((await ckbRpc("get_cells_capacity", [{ script: lock, script_type: "lock" }]))?.capacity ?? "0x0");
console.log(`\n>>> send about 300 testnet CKB to ${address}\n`);
t0 = Date.now();
await waitFor(hasText("Ready to open a channel"), 30 * 60_000, "testnet CKB at the wallet's address");
say(`funded: ${ckb(await onChain())} arrived at the address (${((Date.now() - t0) / 1000).toFixed(0)} s after asking)`);
await shot("2-funded.png");

// ---------------------------------------------------------------- 2. open a channel
const openLabel = await evaluate(`[...document.querySelectorAll('button')].find(e=>e.textContent.startsWith("Open a channel with Araknet"))?.textContent`);
t0 = Date.now();
await clickButton("Open a channel with Araknet");
await waitFor(hasText("Opening your channel"), 120_000, "the channel to start opening");
await shot("3-opening.png");
await waitFor(hasText("Your channel with Araknet"), 20 * 60_000, "the channel to be ready");
const ch = await onNode(`const c=await f.listChannels({}); return (c.channels||[]).find(x=>x.state.state_name==="ChannelReady")`);
const fundingTx = ch.channel_outpoint.slice(0, 66);
say(`"${openLabel}": channel ${ch.channel_id} ready ${((Date.now() - t0) / 1000).toFixed(0)} s after the click; funding tx ${fundingTx} (${EXPLORER}${fundingTx}); the wallet's side ${ckb(ch.local_balance)}, Araknet's side ${ckb(ch.remote_balance)}`);
await shot("4-ready.png");

// ---------------------------------------------------------------- 3. buy 10 answers
const answers = async () => (await api(`/api/balance/${userId}`)).answersLeft;
const before = await answers();
t0 = Date.now();
if (!(await clickButton("10 answers"))) throw new Error("no enabled 10-answer button");
await waitFor(`document.querySelector('.walletstatus')?.innerText.startsWith("Paid") || !!document.querySelector('.walleterror')`, 60_000, "the purchase");
const boughtIn = Date.now() - t0;
const failed = await evaluate(`document.querySelector('.walleterror')?.innerText || ""`);
if (failed) throw new Error(failed);
const inv = replies.find((r) => r.path === "/api/wallet/invoice")?.body;
const status = await api(`/api/wallet/invoice/${inv.paymentHash}?userId=${userId}`);
const paid = await onNode(`return await f.getPayment({payment_hash:${JSON.stringify(inv.paymentHash)}})`);
say(`bought 10 answers: ${ckb(inv.amountShannons)} paid from the browser's channel (fee ${ckb(BigInt(paid.fee))}), shown as paid ${(boughtIn / 1000).toFixed(1)} s after the click; payment hash ${inv.paymentHash}; the browser node says "${paid.status}", Araknet says "${status.status}"; answers on Araknet ${before} → ${await answers()}`);
if (status.status !== "paid" || paid.status !== "Success") throw new Error("purchase not settled on both sides");
await shot("5-bought.png");

// ---------------------------------------------------------------- 4. send 5 answers back
await evaluate(`(()=>{const e=document.querySelector('#wallet-back');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,"5");e.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
await sleep(300);
const mid = await answers();
t0 = Date.now();
if (!(await clickButton("Send back"))) throw new Error("no enabled Send back button");
await waitFor(`document.querySelector('.walletstatus')?.innerText.startsWith("Received") || !!document.querySelector('.walleterror')`, 60_000, "the cash-out");
const backIn = Date.now() - t0;
const failedBack = await evaluate(`document.querySelector('.walleterror')?.innerText || ""`);
if (failedBack) throw new Error(failedBack);
const out = replies.find((r) => r.path === "/api/cashout")?.body;
const got = await onNode(`return await f.getInvoice({payment_hash:${JSON.stringify(out.receipt.paymentHash)}})`);
say(`sent 5 answers back: ${ckb(out.paidOutShannons)} paid by Araknet into the browser's channel, shown ${(backIn / 1000).toFixed(1)} s after the click; payment hash ${out.receipt.paymentHash}; the browser node reports its invoice "${got.status}"; answers on Araknet ${mid} → ${await answers()}`);
if (got.status !== "Paid") throw new Error("cash-out not received by the browser node");
const chNow = await onNode(`const c=await f.listChannels({}); return (c.channels||[]).find(x=>x.state.state_name==="ChannelReady")`);
await waitFor(hasText(`${ckb(chNow.remote_balance).replace(" CKB", "")} CKB`), 20_000, "the page to show the new channel balance").catch(() => {});
await shot("6-sent-back.png");
say(`channel before closing: the wallet's side ${ckb(chNow.local_balance)}, Araknet's side ${ckb(chNow.remote_balance)}`);
await books("with the channel open");

// ---------------------------------------------------------------- optional: hold the channel open
const HOLD = Number(process.env.HOLD_MINUTES || 0);
if (HOLD > 0) {
  const end = Date.now() + HOLD * 60_000;
  let checks = 0, drops = 0, stalls = 0;
  while (Date.now() < end) {
    await sleep(30_000);
    checks++;
    const strip = await evaluate(`document.querySelector('.walletstrip')?.innerText || ""`).catch(() => "");
    if (!strip.includes("connected") || strip.includes("connecting")) drops++;
    if (await evaluate(`!!document.querySelector('.walletstall')`).catch(() => false)) stalls++;
  }
  const n0 = await answers();
  t0 = Date.now();
  if (!(await clickButton("10 answers"))) throw new Error("no enabled 10-answer button after the hold");
  await waitFor(`document.querySelector('.walletstatus')?.innerText.startsWith("Paid") || !!document.querySelector('.walleterror')`, 60_000, "the purchase after the hold");
  const err = await evaluate(`document.querySelector('.walleterror')?.innerText || ""`);
  if (err) throw new Error(`after the hold: ${err}`);
  say(`held the channel open ${HOLD} min: ${checks} checks, page showed "connecting" in ${drops}, Reconnect offered in ${stalls}; then bought 10 more answers in ${((Date.now() - t0) / 1000).toFixed(1)} s (answers ${n0} → ${await answers()})`);
}

// ---------------------------------------------------------------- 5. close
const atAddress = await onChain();
t0 = Date.now();
await clickButton("Close the channel");
await sleep(400);
await clickButton("Yes, close it");
await waitFor(`${hasText("Closing the channel")} || ${hasText("Ready to open a channel")}`, 120_000, "the close to start");
await shot("7-closing.png");
let back = atAddress;
for (let i = 0; i < 120 && back <= atAddress; i++) {
  await sleep(10_000);
  back = await onChain();
}
if (back <= atAddress) throw new Error("the channel's CKB did not come back within 20 minutes");
const txs = (await ckbRpc("get_transactions", [{ script: lock, script_type: "lock", group_by_transaction: true }, "asc", "0x64"])).objects.map((o) => o.tx_hash);
const closeTx = txs.find((h) => h !== fundingTx && txs.indexOf(h) > txs.indexOf(fundingTx));
say(`closed cooperatively: ${ckb(back - atAddress)} came back to the wallet's address ${((Date.now() - t0) / 1000).toFixed(0)} s after the click (closing tx ${closeTx}, ${EXPLORER}${closeTx}); the address now holds ${ckb(back)}`);
say(`the wallet's address on chain, in order: ${txs.map((h) => (h === fundingTx ? `${h} (channel funding)` : h === closeTx ? `${h} (channel close)` : `${h} (CKB sent in)`)).join("; ")}`);
await waitFor(hasText("Ready to open a channel"), 90_000, "the page to show the CKB back at the address").catch(() => {});
await shot("8-closed.png");
await books("after");

// ---------------------------------------------------------------- keys stay in the page
const keys = JSON.parse(await evaluate(`localStorage.getItem("araknet.fiberWallet.v1")`));
const leaks = sent.filter((x) => x.includes(keys.fiberKey) || x.includes(keys.ckbKey)).length;
say(`keys stay in the browser: of ${sent.length} requests and websocket frames the page sent, ${leaks} contained either private key`);
if (leaks) throw new Error("a key left the page");

if (process.env.NO_EVIDENCE) process.exit(0);
writeFileSync(
  new URL("../evidence/browser-wallet.md", import.meta.url),
  `${log[0]}\n\nA Fiber node running inside a web page (fiber-js 0.10.1, WASM) on the hosted site: created, funded with testnet CKB, then a real channel with Araknet's node over secure WebSocket — buy answers, send answers back, close. Each line is checked from the page's own node, Araknet's public API or CKB testnet. Screenshots in \`evidence/browser-wallet/\`. Produced by \`node scripts/browser-wallet-live.mjs\`.\n\n${log.slice(1).map((l) => `- ${l}`).join("\n")}\n`,
);
console.log("\nwrote evidence/browser-wallet.md");
process.exit(0);
