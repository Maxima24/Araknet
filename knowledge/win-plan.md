# Win plan — written Dec 13 2026 (strategist), for the human to decide

Inputs: `research_notes/Fiber field and market Dec 13/field-scan.md` (field scan, every claim with
a URL) and `.../market.md` (market pass, every claim with URL, date and reliability tag). Both are
local research notes. Checked first-hand by the strategist on Dec 13: OpenAI's Aug 6 2026 post
(unlimited text chats for Free and Go users, a free "Think" button); e-Conomy SEA 2026 (1–2% of
SEA-6 pay for gen AI, 243M users); Meterline's repo (created Dec 11, 5 commits) and live site.

## 1. Where we stand, in one paragraph

Araknet is the deepest consumer AI chat on Fiber: the only one with a per-answer reseller cut,
refunds to the cent, books reconciled against the nodes, crash-safe no double charge, 108 ms
median settle, published funding and close transactions, and a reading panel with documents and
"ask about this page". It loses today on the first minute a judge spends: **no public link, no
CKBoost filing found, no video, two budget models**. And the market moved under the old pitch:
**everyday text AI is now free and unlimited**, so a cheap budget answer is not a product.

## 2. The position (proposed — the human decides)

**Top AI models, one answer at a time, bought like pulsa.** Use free AI every day; when an answer
matters, buy one Claude / GPT / Gemini top-model answer for about Rp900 at the counter that
already sells your airtime — no subscription, no card, no crypto, no ads — and that counter earns
on every answer, settled over Fiber.

The sentence a judge repeats: *"Meter and Meterline sell AI by the CKB to people who run a Fiber
node; Araknet sells top-model answers by the rupiah to people who never will — through the airtime
resellers who already serve them, each paid per answer over Fiber."*

Tagline: retire "Pay per thought" (Meter's Product Hunt listing uses it). Options: "Top AI, by
the answer." · "The best AI, one answer at a time." · "Premium AI, pulsa-sized."

## 3. The field (top threats, Dec 13)

| Rival | Their edge over us | Our answer |
|---|---|---|
| **Meterline** (AdminNull0/meterline) — our exact pitch, live 24/7, filed on CKBoost with a video | Public link, filed, public channel | Real models vs 3B-parameter models; no CKB on screen; refunds, reconciliation, reseller cut; 108 ms vs ~0.5 s |
| **Meter** (meter.heclab.xyz) — live, streaming, 13 models, free tier, user-owned nodes | First minute: free, big models, streaming, web search | Price known before asking; no wallet; reseller channel; proof; reader panel |
| **Blitz** (Ritik200238/blitz) — 445 commits, public routing, crash-test reconciliation | Proof rigour equal to ours; public network | Consumer product with a business; we must not lose the proof contest — show ours in the app |
| **Fiber PayLink** — browser nodes, live demo, 1% fee as a Fiber payment | Non-custodial, live | Our cut is automatic per answer, not a pasted invoice |
| **Asklane** — polished judges' 2-minute test, in-browser receipt check | Judge-first packaging | Copy the packaging idea: a 2-minute judge path and a Verify button |

Not threats on substance: FiberStream Pay (simulated by default), Fiber AI Meter (canned LLM),
FiberTap / FiberMeter / MeterKey (developer plumbing, stale or simulated).

## 4. Market analysis — the new spine (every number in the notes with its source)

1. **243M gen-AI users in SEA-6; only 1–2% pay** (e-Conomy SEA 2026, Oct 21 2026, official).
2. **Everyday AI is free and unlimited** (OpenAI, Aug 6 2026) — the money is in *top-model*
   answers, which stay behind subscriptions.
3. **ChatGPT Plus in Indonesia is Rp349,000/month = 7.8× Telkomsel's monthly ARPU**; ChatGPT Go
   ₹399 = 1.8× Jio ARPU (derived from press figures).
4. **Most people need heavy AI only sometimes**: after GPT-5, 7% of free users and 24% of Plus
   users used reasoning daily (Altman, Aug 2025, press).
5. **The airtime channel already sells AI — but only as subscriptions**: Telkomsel ChatGPT Go
   vouchers, Indosat/XLSmart Gemini bundles; 1.06M BRILink agents. No per-answer AI through pulsa
   exists — that is Araknet's slot.

Counter-evidence we answer before a judge asks:
- *"Telcos give premium AI away."* Free years end; Perplexity India after Airtel's free year:
  ~14M MAU, ~$156K monthly mobile revenue. Giveaways don't convert to subscriptions — a
  pay-when-it-matters answer is the conversion path they lack.
- *"Willingness to pay is near zero."* Our model needs occasional purchases, not a habit: three
  top-model answers a day ≈ Rp50K/month, a seventh of Plus.
- *"Crypto can't be a payment in Indonesia (BI/OJK)."* Exactly why Araknet sells rupiah credit and
  keeps Fiber on the operator side — rivals show CKB prices to consumers. (Legal check still
  needed; say "designed to fit", not "compliant".)
- *"Per-item payment decisions put people off (Szabo, Odlyzko)."* Prepaid packs and a price known
  before asking — Odlyzko's own carve-out is carrier-style microtransactions.
- Our user validation is the freshest evidence in the room; run it (§6, P0-5).

Unit economics to rebuild (business-case.md still assumes a budget model at $0.002–0.003): price
premium models in answers (1 answer ≈ $0.005) to clear ~50% margin on a typical answer —
starting points from the market pass: Claude Sonnet 5.5 and GPT-6.2 Sol 6 answers, Gemini 4 Neon
8, Claude Opus 5.5 10. **Measure real cost per answer on 10 sample questions per model before
fixing prices** (reasoning tokens and attached pages raise cost; our page text is capped at
12,000 characters, ≈ 3k tokens).

## 5. The nine criteria — gap and action

| Criterion | Today | Action that wins it |
|---|---|---|
| Functional completeness | Strong, 15/15 checks | Keep the checks green on the hosted deploy |
| User flow / experience | Strong in-app; no first-minute path | Starter answers for new users; 2-minute judge path; reveal the paid answer progressively |
| Relevance to Fiber/CKB | Private channels, custodial | Service node public: announced, public channel to a hub; reseller cut + receipts front and centre; a live status panel |
| Technical soundness | Strong | Show it: status panel (nodes, channels, last settle, books balanced) |
| User friendliness | Best in field (no crypto) | Rupiah prices on packs; premium picker that explains price in answers |
| Market viability | Good research, old economics, no validation | §4 spine; rebuilt unit economics; validation run |
| Documentation quality | Strong | README opens with the judge path and an honest comparison table |
| Practical usefulness | Reader, documents, ask-about-page | Top models make the answers worth paying for |
| Further development | Roadmap exists | "Pay with your own Fiber wallet" (superset of Meter), stablecoin, hosted LSP |

## 6. Actions, in order

**P0 — only the human can do these (each blocks a scored field)**
1. Public 24/7 link: choose the VPS. Builder then deploys nodes, backend and frontend
   (`infra/setup-nodes.sh`) and makes the service node public. Target Dec 14.
2. CKBoost: file the project-details quest (Quest 2) now — Araknet is absent from the public
   filings; deliverables (Quest 3) by Dec 17.
3. Team: decide (Best Team $1,000; post-event VC support requires a team).
4. OpenRouter key into the admin console so the premium models can be added.
5. User validation on the public link, Dec 15–16 (playbook: `research_notes/Pay per thought AI
   execution/user_testing_and_pitch_evidence.md`); test the premium question: "one top-model
   answer for Rp900?".
6. Video (script in the brief) once the hosted link works.

**P1 — builder, by the Dec 14 freeze (small, each needs an amendment line)**
1. Premium roster: add the models, measure cost per answer, set prices and max tokens.
2. Verify button on receipts: checks sha256(preimage) = payment hash in the browser.
3. Public status panel: nodes online, channels, last settle time, books balanced — read-only.
4. Starter answers for a new visitor (operator-funded, rate-limited) so a judge never meets a
   top-up wall first.
5. Rupiah (and rupee) prices on answer packs — the top-up stays simulated fiat and the REAL vs
   SIMULATED table says so.
6. Progressive reveal of the already-paid answer (display only; payment unchanged).

**P2 — strategist + packager, Dec 15–16**
1. Rewrite `knowledge/business-case.md` around premium answers (§4).
2. README: the judge's 2-minute path first; an honest "How Araknet compares" table.
3. CKBoost answers drafted in the repo; pitch deck PDF.

**Not doing, and the line we use if asked**
- Pay-per-chunk streaming: "You know the price before you ask — and you're never charged for an
  answer that doesn't exist: the answer is produced first and paid on delivery."
- User-owned wallets in this event: "Our users will never run a node. Holding prepaid credit is
  how airtime works, refunds prove it isn't trapped — and own-wallet payment is next on the
  roadmap."

## 7. Decisions for the human

1. The position and tagline (§2).
2. Which P1 items to build before the freeze (each is new scope → an amendment line).
3. Starter answers: how many per new visitor.
4. The VPS, the CKBoost filing, the team, the OpenRouter key, the validation run.
