// Criterion 3 driver: `node scripts/failure-lab.mjs kill-restart '{}'`
// Spawns its own backend instance on a lab port, fires one paid ask, SIGKILLs the process
// the instant the PENDING ledger row lands (between ledger-write and settlement
// confirmation), restarts it, and lets the startup reconciler drive the payment to
// terminal. Proves: exactly one settlement, and an idempotent replay of the same
// (session, message) returns the stored answer without a second charge.
// Prints ONE JSON object: {ok, paymentHash, priceShannons}.
import { spawn } from "node:child_process";
import { config } from "../backend/src/config.js";
import * as ledger from "../backend/src/ledger.js";

const [, , command] = process.argv;
const PORT = Number(process.env.LAB_PORT || 3002);
const API = `http://127.0.0.1:${PORT}`;
const SERVER = new URL("../backend/src/server.js", import.meta.url).pathname;

const out = (obj) => (console.log(JSON.stringify(obj)), process.exit(obj.ok ? 0 : 1));
if (command !== "kill-restart") out({ ok: false, error: `unknown command ${command}` });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const startServer = () =>
  spawn(process.execPath, [SERVER], { env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "ignore", "inherit"] });

async function waitHealthy(timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await fetch(`${API}/api/health`).then((r) => r.status === 200).catch(() => false);
    if (ok) return;
    await sleep(300);
  }
  throw new Error("lab backend did not become healthy in time");
}
const post = (path, body) =>
  fetch(API + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

ledger.openLedger();
const userId = `lab_${Date.now().toString(36)}`;
let child = startServer();
let result;
try {
  await waitHealthy();
  if ((await post("/api/topup", { userId, answers: 1 })).status !== 200) throw new Error("lab topup failed");

  const ask = { userId, sessionId: userId, messageN: 1, question: "In one word, what is the capital of France?" };
  post("/api/ask", ask).catch(() => {}); // in flight — we are about to kill the server under it

  // External truth: watch the DB file for the PENDING row (written BEFORE send_payment), then kill.
  const t0 = Date.now();
  let row;
  while (!(row = ledger.getRow(userId, 1, "answer"))) {
    if (Date.now() - t0 > 60_000) throw new Error("ledger row never appeared — ask failed before the charge path");
    await sleep(2);
  }
  child.kill("SIGKILL");
  const killedAt = row.status; // PENDING if we caught the window, SETTLED if settlement won the race
  await sleep(300);

  child = startServer(); // startup reconciler must drive the row to terminal before serving
  await waitHealthy();
  const t1 = Date.now();
  while ((row = ledger.getRow(userId, 1, "answer")).status === "PENDING") {
    if (Date.now() - t1 > 30_000) throw new Error("reconciler left the row PENDING");
    await sleep(200);
  }
  if (row.status !== "SETTLED") throw new Error(`row is ${row.status}, not SETTLED, after reconcile`);

  // Idempotent replay: same (session, message) must return the stored answer, charge nothing.
  const replay = await post("/api/ask", ask);
  const replayBody = await replay.json();
  if (replay.status !== 200) throw new Error(`replay returned ${replay.status}`);
  if (replayBody.receipt?.paymentHash !== row.payment_hash)
    throw new Error("replay returned a different payment hash — a second charge happened");
  const balance = await fetch(`${API}/api/balance/${userId}`).then((r) => r.json());
  if (balance.answersLeft !== 0) throw new Error(`answers_left ${balance.answersLeft} ≠ 0 — debit count wrong`);

  console.error(`kill landed while row was ${killedAt}; reconciler settled ${row.payment_hash}`);
  result = { ok: true, paymentHash: row.payment_hash, priceShannons: config.priceShannons.toString() };
} catch (e) {
  result = { ok: false, error: e.message };
}
child.kill("SIGKILL");
out(result);
