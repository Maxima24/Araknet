// HTTP edge. Routes translate HTTP ↔ domain calls and nothing else — no `if` about money.
// Error taxonomy (SPEC §5): refusal → 402, settlement → 502, anything else → 500 transport.
import express from "express";
import { config } from "./config.js";
import * as fiber from "./fiber.js";
import * as ledger from "./ledger.js";
import * as billing from "./billing.js";

const app = express();
app.use(express.json());
app.use(express.static(new URL("../../frontend", import.meta.url).pathname));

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
    const { userId, sessionId, messageN, question } = body ?? {};
    if (!userId || !sessionId || !Number.isInteger(messageN) || !question?.trim())
      throw Object.assign(new Error("userId, sessionId, integer messageN and question are required"), { httpStatus: 400, httpClass: "refusal" });
    return billing.chargeForAnswer(userId, sessionId, messageN, question);
  }),
);

app.get("/api/balance/:userId", wrap(({ params }) => ({ answersLeft: ledger.answersLeft(params.userId) })));

app.post("/api/topup", wrap(({ body }) => billing.topUp(body?.userId, body?.answers)));

app.post("/api/cashout", wrap(({ body }) => billing.cashOut(body?.userId)));

app.get("/api/receipts", wrap(({ query }) => ({ receipts: ledger.receipts(query.userId || undefined) })));

app.get("/api/reconcile", wrap(() => billing.reconcile()));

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
