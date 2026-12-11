// HTTP edge. Routes translate HTTP ↔ domain calls and nothing else — no `if` about money.
// Error taxonomy (SPEC §5): refusal → 402, settlement → 502, anything else → 500 transport.
import { timingSafeEqual } from "node:crypto";
import express from "express";
import { config } from "./config.js";
import * as fiber from "./fiber.js";
import * as ledger from "./ledger.js";
import * as billing from "./billing.js";
import * as llm from "./llm.js";

const app = express();
app.use(express.json());
app.use(express.static(new URL("../../public", import.meta.url).pathname));

const wrap = (handler) => async (req, res) => {
  try {
    res.json(await handler(req));
  } catch (e) {
    res.status(e.httpStatus ?? 500).json({ error: { class: e.httpClass ?? "transport", message: e.message } });
  }
};

app.post(
  "/api/ask",
  wrap(({ body }) => {
    const { userId, sessionId, messageN, question, model } = body ?? {};
    if (!userId || !sessionId || !Number.isInteger(messageN) || !question?.trim())
      throw Object.assign(new Error("userId, sessionId, integer messageN and question are required"), { httpStatus: 400, httpClass: "refusal" });
    return billing.chargeForAnswer(userId, sessionId, messageN, question, model || undefined);
  }),
);

// Which models a consumer may pick from — display names only, no keys or URLs.
app.get("/api/models", wrap(() => llm.publicModels()));

app.get("/api/balance/:userId", wrap(({ params }) => ({ answersLeft: ledger.answersLeft(params.userId) })));

app.post("/api/topup", wrap(({ body }) => billing.topUp(body?.userId, body?.answers)));

app.post("/api/cashout", wrap(({ body }) => billing.cashOut(body?.userId)));

app.get("/api/receipts", wrap(({ query }) => ({ receipts: ledger.receipts(query.userId || undefined) })));

app.get("/api/reconcile", wrap(() => billing.reconcile()));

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
app.listen(config.port, () => console.log(`araknet backend on :${config.port}`));
