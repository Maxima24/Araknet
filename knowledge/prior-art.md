# Prior art — closest existing projects

Full research: `research_notes/Sponsored WiFi Pass winning strategy/competitive_field.md` and
`research_notes/Pay per thought AI execution/`.

## Inside this hackathon's field (~18 public repos, Nov 20–Dec 10 2026)

- **≥5 near-identical HTTP-402/L402 micropayment gateways** (fiber-payflow, fiber-ai-meter,
  fibertap-ckb-l402, fiber-meter, fotolista-fiber) — ALL developer plumbing: API gateways that
  meter AI/API calls for developers. Several run SIMULATED Fiber meshes (no shared public LSP).
  None is a consumer product.
- **fiber-paylink** — polished SEA merchant checkout; real browser WASM payments.
- **ZeroBreak** — bounded prepaid venue tab, hold invoices, 3 live FNN nodes on Pudge with
  published funding txs. Closest evidence bar; attendee-funded, not AI.
- **toastmanAu/hack-dec-26** — pay-per-time power outlet on real hardware; honest failure logs.

## Prior ecosystem demos

- **Scryve Reads** (t/10304) — pay-per-read articles, L402 + hold invoices, fnn v0.8.1.
- **Charge-as-You-Go EV** (t/10293) — 0.5 CKB invoice every 5s; author admits server-side simulation.
- **MeterNet** (t/11041, Spark grant) — per-MB Wi-Fi metering; 681 payments, median 293ms, verify
  script + preimage receipts = the published evidence bar to match.
- **AgentPay, Dular, FiberNuts, Spindle/FiberLatch** — all two-party, consumer-self-funds patterns.

## Outside the ecosystem

- **ChatGPT Go** — OpenAI's own down-market move (₹399 India → free year → $8 global): proof the
  $20 subscription fails most of the world, and proof the incumbent answers with cheaper
  subscriptions, not per-use (card rails prevent it).
- **OpenRouter / API aggregators** — pay-per-token for developers with API keys; not consumer.
- No consumer pay-per-answer AI chat app with hidden channel settlement found as of Dec 10 2026 —
  **superseded Dec 13**: see Meter below.

## Field scan Dec 13 2026 (CKBoost public filings: 177 registrants, 49 Quest 2, 22 Quest 3)

Full table and sources: `research_notes/Fiber field and market Dec 13/field-scan.md`.
- **Meterline** (AdminNull0/meterline, created Dec 11) — Araknet's exact pitch (pay per AI
  answer, students/freelancers in SEA, LatAm, Africa), live 24/7 on real fnn 0.10.1 with a public
  channel, filed both quests with a video. Small open models, CKB prices on screen, no refunds,
  no reseller layer, ~0.5 s settle.
- **Blitz** (Ritik200238/blitz) — AI agents paying people for micro-tasks; the most rigorous
  Fiber build (public routing, browser nodes, crash-test reconciliation). Not filed yet.
- **Fiber PayLink**, **Asklane**, **Handoff** — live demos with videos and on-chain evidence;
  Asklane's judge-first 2-minute test and in-browser receipt check are worth matching.
- No other entry has a per-answer reseller cut paid over Fiber.
- **Araknet was absent from the public CKBoost filings on Dec 13.**

## Direct rival found Dec 13 2026: Meter

- **Meter** (https://meter.heclab.xyz; Product Hunt "Meter – Pay per thought AI") — live consumer
  AI chat on Fiber testnet. Pays per ~100-token chunk while the answer streams, Stop button;
  13 models via OpenRouter (4 free, no account); prices shown in CKB; web search 2.6 CKB.
  Non-custodial: email sign-in via CKB KeyWay gives each user their own Fiber node, which opens
  a channel to Meter's node — its payment node "meter-receiver" is on the public Fiber testnet
  graph (seen from our service node, Dec 13). No public repo found; entry in this hackathon
  unconfirmed. Screenshots and served code: session scratchpad `meter/`.
- **Re-read Dec 16 2026** (its front page): six tiers of its own — Lite (free, no account), Auto,
  Flash, Pro, Max, Research (web search, 2.6 CKB a search); paid answers need a wallet, either the
  person's own or one made by email sign-in through KeyWay; Stop prevents the next invoice but a
  payment in flight can settle; no refund policy, reseller program or fiat option on the page.
- What it means: Araknet is **not** the first consumer pay-per-answer AI chat on Fiber. Never
  claim "first". Compete on who it serves and what it proves (below).

## The one-sentence differentiation a judge would repeat

The old sentence was retired on Dec 13 because it claimed "first", and Meter and Meterline
exist. The replacement was adopted on Dec 14 with the position in Amendment 3 (tagline "Top AI,
by the answer."):

"Meter and Meterline sell AI by the CKB to people who run a Fiber node; Araknet sells top-model
answers by the rupiah to people who never will — through the airtime resellers who already serve
them, each paid per answer over Fiber."

Amendment 3 also adds optional ways into CKB: pay from your own Fiber wallet, cash out to it, and
an outside reseller node. These widen the door for crypto users without changing the default
customer, who still never needs a node.

## Differentiation discipline precedent

Spark rejected FiberVPN (Dec 4, t/11300) for insufficient differentiation from MeterNet — "both
use Fiber to charge for network usage." Frame Araknet by WHO PAYS WHAT FOR WHAT (consumer buys
answers; reseller earns per answer; developer gateways sell plumbing), never "another 402 demo."
