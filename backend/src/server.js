// HTTP edge. Routes translate HTTP ↔ domain calls and nothing else — no `if` about money.
// Error taxonomy (SPEC §5): refusal → 402, settlement → 502, anything else → 500 transport.
import { timingSafeEqual } from "node:crypto";
import express from "express";
import { config } from "./config.js";
import * as fiber from "./fiber.js";
import * as ledger from "./ledger.js";
import * as billing from "./billing.js";
import * as llm from "./llm.js";
import * as reader from "./reader.js";

const app = express();
// The app's own proxy runs on this machine and passes the visitor's address along; trust only it.
app.set("trust proxy", "loopback");
app.use(express.json());
app.use(express.static(new URL("../../public", import.meta.url).pathname));

const wrap = (handler) => async (req, res) => {
  try {
    res.json(await handler(req));
  } catch (e) {
    res.status(e.httpStatus ?? 500).json({ error: { class: e.httpClass ?? "transport", message: e.message, ...(e.details ?? {}) } });
  }
};

app.post(
  "/api/ask",
  wrap(({ body }) => {
    const { userId, sessionId, messageN, question, model, pageUrl } = body ?? {};
    if (!userId || !sessionId || !Number.isInteger(messageN) || !question?.trim())
      throw Object.assign(new Error("userId, sessionId, integer messageN and question are required"), { httpStatus: 400, httpClass: "refusal" });
    if (pageUrl !== undefined && pageUrl !== null && typeof pageUrl !== "string")
      throw Object.assign(new Error("pageUrl must be a web address"), { httpStatus: 400, httpClass: "refusal" });
    return billing.chargeForAnswer(userId, sessionId, messageN, question, model || undefined, pageUrl || undefined);
  }),
);

// Which models a consumer may pick from — display names only, no keys or URLs.
app.get("/api/models", wrap(() => llm.publicModels()));

app.get("/api/balance/:userId", wrap(({ params }) => ({ answersLeft: ledger.answersLeft(params.userId) })));

app.post("/api/topup", wrap(({ body }) => billing.topUp(body?.userId, body?.answers)));

app.post("/api/welcome", wrap((req) => billing.welcome(req.body?.userId, req.ip)));

app.get("/api/status", wrap(() => billing.status()));

// With an invoice from the user's own Fiber wallet, unused bought answers are paid out to it
// (capped on testnet); without one, the original refund path.
app.post("/api/cashout", wrap(({ body }) => billing.cashOut(body?.userId, body?.invoice)));

// Pay with your own Fiber wallet: an invoice for N answers, then poll until it is paid.
app.post("/api/wallet/invoice", wrap(({ body }) => billing.walletInvoice(body?.userId, body?.answers)));
app.get("/api/wallet/node", wrap(() => billing.walletNode()));
app.get("/api/wallet/invoice/:paymentHash", wrap(({ params, query }) => billing.walletInvoiceStatus(query.userId, params.paymentHash)));

// Arrived through an outside reseller: their node earns the commission on this user's answers.
app.post("/api/referral", wrap(({ body }) => billing.referral(body?.userId, body?.code)));

app.get("/api/receipts", wrap(({ query }) => ({ receipts: billing.receiptsWithAnswers(query.userId || undefined) })));

app.get("/api/reconcile", wrap(() => billing.reconcile()));

// --- Side-panel reader: links and PDFs from answers open inside Araknet. Free to use;
// a shared budget of requests per minute keeps it from being used as a crawler. ---
const READS_PER_MINUTE = 120;
let readWindow = { start: Date.now(), count: 0 };
function readBudget() {
  if (Date.now() - readWindow.start > 60_000) readWindow = { start: Date.now(), count: 0 };
  if (++readWindow.count > READS_PER_MINUTE)
    throw Object.assign(new Error("the reader is busy — try again in a minute"), { httpStatus: 429, httpClass: "refusal" });
}
app.get("/api/reader", wrap(({ query }) => (readBudget(), reader.readForPanel(query.url, query.hint))));
app.get("/api/reader/archive", wrap(({ query }) => (readBudget(), reader.archiveForPanel(query.url))));
app.get("/api/reader/video", wrap(({ query }) => (readBudget(), reader.videoCheck(query.id))));
app.get("/api/reader/file", async (req, res) => {
  try {
    readBudget();
    const { name, length, stream } = await reader.fileStream(req.query.url);
    res.set({
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="${name.endsWith(".pdf") ? name : name + ".pdf"}"`,
      "x-content-type-options": "nosniff",
      "cache-control": "private, max-age=600",
      ...(length ? { "content-length": String(length) } : {}),
    });
    res.on("close", () => stream.destroy()); // the person closed the panel: stop fetching
    stream.on("error", () => res.destroy()); // cut off mid-way: the viewer sees an incomplete download
    stream.pipe(res);
  } catch (e) {
    res.status(e.httpStatus ?? 500).json({ error: { class: e.httpClass ?? "transport", message: e.message } });
  }
});

// --- Operator-only: LLM keys are set from the admin dashboard, never committed. ---
function adminOnly(req) {
  const token = process.env.ADMIN_TOKEN ?? "";
  const given = req.get("x-admin-token") ?? "";
  const ok =
    token.length > 0 &&
    given.length === token.length &&
    timingSafeEqual(Buffer.from(given), Buffer.from(token));
  if (!ok)
    throw Object.assign(new Error("admin token required (set ADMIN_TOKEN in backend/.env)"), {
      httpStatus: 401,
      httpClass: "refusal",
    });
}
app.get("/api/admin/llm", wrap((req) => (adminOnly(req), llm.listProviders())));
app.post("/api/admin/llm", wrap((req) => (adminOnly(req), llm.upsertProvider(req.body?.name, req.body))));
app.post("/api/admin/llm/activate", wrap((req) => (adminOnly(req), llm.setActive(req.body?.name))));
app.delete("/api/admin/llm/:name", wrap((req) => (adminOnly(req), llm.removeProvider(req.params.name), { ok: true })));
app.post(
  "/api/admin/llm/test",
  wrap(async (req) => {
    adminOnly(req);
    const t0 = Date.now();
    const sample = await llm.answer("Reply with the single word: ready", req.body?.name || undefined);
    return { ok: true, name: req.body?.name ?? null, sample: sample.slice(0, 80), ms: Date.now() - t0 };
  }),
);

app.get("/api/health", async (_req, res) => {
  const names = ["paymaster", "service", "reseller"];
  const nodes = {};
  await Promise.all(
    names.map(async (n) => {
      try {
        const { channels = [] } = await fiber.listChannels(config.nodes[n]);
        nodes[n] = channels.some((c) => c.state?.state_name === "ChannelReady");
      } catch {
        nodes[n] = false;
      }
    }),
  );
  const ok = names.every((n) => nodes[n]) && billing.reconcilerClean;
  res.status(ok ? 200 : 503).json({ nodes, reconcilerClean: billing.reconcilerClean });
});

ledger.openLedger();
await billing.runReconciler().catch((e) => console.error("reconciler:", e.message));
billing.startWatchers(); // outside channels' opening balances, wallet invoices, outside commissions
app.listen(config.port, config.host, () => console.log(`araknet backend on ${config.host}:${config.port}`));
