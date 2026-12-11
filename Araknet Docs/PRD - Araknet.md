# Araknet — Product Requirements Document

**Product name:** Araknet — the pay-per-thought AI. The spider mark is the brand: a spider spins fiber threads into a web, as Araknet spins Fiber payment channels into a network that sells intelligence one answer at a time.
**Date:** 10 December 2026
**Status:** Draft v1 — hackathon build ("Show Me the Use Case: Fiber Network Product Hackathon", deadline 18 Dec 2026, 23:59 UTC, no extensions)

---

## 1. Overview

A consumer AI chat app with no subscription. The user asks questions exactly as they would in ChatGPT; each answer costs a fraction of a cent, deducted from a small prepaid balance shown as **"answers left."** Settlement happens per answer over a hidden Fiber payment channel on Nervos CKB — the user never sees a wallet, a token, or the word blockchain. The product thesis: asking an AI something is the fastest-growing daily compulsion on earth, ~95% of the people doing it daily pay nothing because the $20/month subscription wall excludes them, and the only reason nobody sells answers one at a time is that card rails cannot process a half-cent transaction. A payment channel can.

## 2. Problem

1. **The subscription wall.** ChatGPT has ~1.2B weekly users; only ~5–6% pay. OpenAI's own ChatGPT Go repricing (₹399 in India → free for a year → $8 global) is a public admission that $20/month fails down-market. $20 is ~9.3% of average monthly income in India and ~4.9% in Indonesia, vs 0.28% in the US.
2. **The rail, not the demand, is the blocker.** A typical AI answer costs $0.002–0.003 wholesale. A card charge carries ~$0.30 + 2.9% — a 60%+ effective fee on a $0.50 charge and an impossible 6,000%+ on a per-answer charge. Stripe officially tells merchants to aggregate micro-charges. Pay-per-use AI for consumers is therefore structurally impossible on card rails.
3. **The precedent.** Prepaid airtime brought telephony to billions who would never sign a contract (India: 90% prepaid; Indonesia: ~97%). UPI processes ~25B transactions/month at tiny average tickets. Consumers at global scale demonstrably transact in micro-amounts when the rail allows it.

## 3. Target users and market

- **First user:** the price-sensitive daily AI user in Southeast Asia — student, freelancer, small trader — who already asks an AI things every day on a free tier, hits limits, and will never pay $20/month.
- **Bottom-up sizing (defensible for judges):** Indonesia alone — ~190M smartphone users, conservatively 30M+ monthly AI users, ~95% unmonetized. Capturing 1% ≈ 300k users ≈ $5–7M ARR at our ARPU, from one country, before resellers.
- **No user segmentation by design:** the compulsion (asking AI) is universal; the product works for any consumer anywhere; SEA is the go-to-market beachhead, not the boundary.

## 4. Product experience

1. **Ask:** a normal chat interface with streaming responses from a real LLM. Indistinguishable in feel from ChatGPT.
2. **Balance:** displayed as **answers left** (e.g., "47 answers"), never in cents, tokens, or CKB. Legible units kill taxi-meter anxiety (prepaid airtime precedent; flat-rate-bias research shows stingy/illegible meters churn users 3–10×).
3. **Top-up:** one button, small minimum (~$0.50 equivalent), local payment methods in production (GoPay/OVO/DANA-style). In the hackathon demo the fiat on-ramp is simulated with testnet funds and labeled as such.
4. **Refund:** unused balance is returned on "cash out" — possible precisely because settlement is per answer.
5. **Reseller (differentiator):** anyone can resell AI credit to neighbors/classmates and earn a commission, split instantly per transaction over Fiber — the prepaid-airtime distribution playbook applied to intelligence.

## 5. Functional requirements

| # | Requirement | Acceptance test |
|---|---|---|
| F1 | Chat with real LLM responses, streamed | Judge asks arbitrary question, gets real answer |
| F2 | Per-answer settlement over Fiber before answer release | Payment visible in receipts ledger with payment_hash + preimage |
| F3 | Balance shown as answers-left; decrements per answer | On-screen counter ticks down in real time |
| F4 | Top-up flow (simulated fiat, labeled) | Balance increases; channel funding reflects it |
| F5 | No duplicate charge on disconnect/reconnect | Kill app mid-answer, reconnect: ledger shows single charge |
| F6 | Graceful stop at zero balance | Mid-conversation exhaustion prompts top-up, no swallowed question |
| F7 | Real-time reseller commission split (3rd node) | Each payment visibly divides platform/reseller shares same-second |
| F8 | Refund of unused balance | Cash-out returns remainder; channel state reconciles |
| F9 | Receipts export + verify script | Script recomputes every preimage against ledger |
| F10 | Reconciliation | User spend = AI-service receipts + reseller receipts = channel deltas |

## 6. Technical architecture

- **Topology:** three fnn nodes on CKB Pudge testnet — user-paymaster (holds prepaid balances), AI-service node (paid per answer), reseller node (commission split). **Private (`public: false`) direct channels only** — verified in v0.10.1 source that own channels route locally without gossip, eliminating the "Failed to build route" class entirely.
- **Settlement loop:** question → `new_invoice` on AI-service node with `sha256(question+answer)` in the description (cryptographic receipt per thought) → `send_payment` (explicit `timeout` always set) → poll `get_payment` at 50–100ms to `Success` → release answer. Idempotency key `(session_id, message_n)` persisted to SQLite **before** paying.
- **Measured expectations (from builders on this exact version/testnet):** 67–293ms median settlement; 100% success over 681 payments in the closest precedent. Payment latency hides inside LLM response time.
- **Pinned version: fnn v0.10.1 by checksum.** Known landmines and mitigations:
  1. Peer disconnect (14–30s) with a payment in flight **force-closes the channel** → quiesce payments before any node restart.
  2. Mixing with v0.11.0-rc force-closes on first payment and migrates the DB one-way → never install the RC anywhere.
  3. RPC 429 collapse under heavy concurrent polling → exponential backoff on 429 (our rate is far below trigger).
  4. Built-in `--restore` deletes restored RocksDB files → cold-copy backups only.
- **Money math:** 100 CKB reserved per channel side (499 funded → 399 spendable); direct-channel fees = 0; faucet gives 10,000 CKB/claim — one claim per node is 3× need. Channel open takes 1–3 min (4 confirmations), done once at setup.
- **Stack:** Next.js front end, Node backend, SQLite ledger, one VPS running all three nodes; cheap-tier LLM API behind the service node.
- **Real vs simulated (disclosed per hackathon rules):** real — Fiber testnet payments, splits, refunds, AI answers, reconciliation. Simulated — fiat on-ramp/off-ramp (described with production architecture: local wallet top-up → channel funding; VASP/stablecoin off-ramp).

## 7. Business model and unit economics

- **Per answer:** wholesale $0.002–0.003 (budget model) → retail $0.005 standard / $0.02 premium → **gross margin ~$0.002–0.01 (50–100% markup).**
- **Per user:** 20 questions/day ≈ $3/month revenue, ~$1.20–1.50/month gross margin — user saves 85% vs ChatGPT Plus.
- **Three engines beyond markup (prepaid-airtime economics):**
  1. **Float** — users prepay, we pay the model provider on terms: negative working capital.
  2. **Breakage** — unspent prepaid balances (10–20% in gift-card/airtime precedent).
  3. **Reseller network** — commission-only distribution (3–6% per top-up, airtime benchmark) = near-zero CAC; the instant per-transaction split is the structural reason Fiber must exist in this product (a Postgres ledger cannot do trust-free three-party sub-cent splits).
- **LTV/CAC:** at $1.30/month gross margin and 10%/month churn → LTV ≈ $10–13 vs SEA paid-CAC $0.50–3 → 4–8×. Model dies above ~25% monthly churn — churn is the most sensitive variable.
- **Moat (honest):** none on supply — margin compresses as providers ship regional tiers (ChatGPT Go). The durable assets are the reseller distribution network and the settlement rail, which generalize to any metered digital good.

## 8. Validation plan (72 hours, Dec 13–16, ≤$150)

Credibility ladder judges use: **money moved > prototype retention > LOIs > clicks > surveys** (stated WTP discounted 2–3×; present survey numbers pre-divided by 2).

1. **Real-money test (the headline):** bare Telegram bot with visible answers-left meter and a small real deposit (~Rp10k). **Target: ≥5 paying strangers** — the one number VC judges remember.
2. **Fake-door landing page:** two randomized pricing buttons (per-answer vs monthly). Validation: ≥10% visitor→signup AND ≥60% choosing pay-as-you-go.
3. **Bot retention:** ≥25% return within 48h; ≥10% of balance-exhausters click top-up.
4. **Survey (n=30–60, labeled directional):** Van Westendorp on a 200-answer pack (not per-answer price), non-leading between-subjects framing, attention traps, behavioral anchor questions.
5. **Kill signals pre-registered:** any two tripped → pitch the experiment-discipline story, not "validated demand."

## 9. Hackathon deliverables and 6-day timeline

Required by rules: hosted product interface, video demo, technical breakdown of Fiber usage, market research / PMF / user-acquisition / GTM sections (CKBoost quest fields **already open — fill from Day 0**), real-vs-simulated disclosure, repo shared with judges, new code only, repo frozen during judging.

| Day | Build | Business/validation |
|---|---|---|
| 0 (Dec 10) | Faucet claims; repo; stack choices | Register CKBoost; start required quest fields |
| 1 | Payment core: 2 nodes, private channel, invoice→pay→poll loop; measure latency; idempotency ledger | — |
| 2 | Chat UI, answers-left balance, simulated top-up, real LLM streaming | Landing page live |
| 3 | 3rd node; live reseller split; reconciliation panel; refunds | Telegram bot live; survey out |
| 4 | **FEATURE FREEZE.** Failure lab (reconnect, exhaustion, restart); verify script; publish funding txs | Tabulate results |
| 5 | Hosted deploy; README (pinned versions, fresh-checkout steps, REAL vs SIMULATED table, differentiation table) | Complete all CKBoost fields with data |
| 6 | Video (top-up → ask → tick → reconnect → split → refund → channel close w/ explorer link); fresh-checkout test | **Submit hours early**; freeze repo, fork |

Cut lines in order: reseller node (keep split in diagram) → refunds → streaming responses. Never cut: failure lab, verify script, video, early submission.

## 10. Success metrics / feasibility gates

- Settlement < 500ms median; end-to-end ask→answer < 4s; settlement success > 99.5%; duplicate charges = 0 (on camera).
- Payment overhead < 2% of a $0.005 answer (vs 6,000%+ on cards — the pitch ratio).
- Demand gates: ≥5 real payers; ≥60% pay-as-you-go preference; ≥25% 48h bot return.
- Economic gates (post-hackathon pilot): gross margin ≥50%; monthly churn <15%; repeat top-up ≥40% in 30 days; ≥5 questions/user/day.

## 11. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Mental transaction costs (flat-rate bias) | Denominate in answers; generous visible balance; daily caps; auto-refill. Same research shows stingy meters churn 3–10× — design accordingly |
| "Why not a database?" | The reseller split + per-answer refundability are the multi-party, trust-free settlement a ledger can't do; without the reseller layer, Fiber is decoration — so the reseller layer ships in the demo |
| Supplier pricing response (ChatGPT Go) | Reseller distribution + rail are the durable assets; markup is not the moat |
| Channel force-close on restart mid-payment | Quiesce-before-restart; demonstrated as a handled case in the failure lab |
| 5 competing HTTP-402 gateway entries | They are developer plumbing; we are the consumer product above that layer — differentiation table in README |
| Judge clicks something broken | Fresh-checkout test Day 6; video as insurance; hosted demo smoke-tested morning of Dec 18 |

## 12. Out of scope (declared future work)

Real fiat on/off-ramps (local wallet integrations, VASP/stablecoin payout), mainnet, multi-hop/public routing, MPP, watchtowers, model marketplace, reseller onboarding at scale, mobile apps.
