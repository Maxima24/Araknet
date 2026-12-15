# Brief — Show Me the Use Case: Fiber Network Product Hackathon

**Status: APPROVED** — approved by the human on 2026-12-11.

## One sentence

**Araknet** is ChatGPT without the subscription: a consumer AI chat app where each answer quietly
settles for a fraction of a cent over a hidden Fiber channel — balance shown as "answers left",
no wallet, no crypto UX — with a reseller's commission split in the same second.

## Why it should win

The judges asked for a user-facing product with a real audience and a business story ("think like
entrepreneurs"; market research / validation / GTM are required, scored CKBoost fields). Araknet's
audience is the ~95% of the world's 1B+ daily AI users who pay nothing because $20/month is
unaffordable down-market (OpenAI's own ChatGPT Go repricing admits this) and card rails cannot
carry a half-cent transaction (Stripe's $0.30 floor = 6,000% fee per answer). Five competing
entries built the 402 pipe for developers; nobody built the consumer product on top. Araknet is
that product, with prepaid-airtime economics (small top-ups, resellers earning per answer) that
the judges' own region proved at telecom scale.

## The three tests

1. **Remove-the-sponsor test:** strip Fiber and what remains is a Postgres ledger with chunky
   prepaid top-ups — which cannot (a) split each answer's revenue to a reseller instantly and
   trust-free, (b) refund an unused balance to the cent, or (c) hand the service provider a
   cryptographic per-answer receipt (preimage). The reseller split and verifiable receipts are the
   product's distribution moat and audit story, and they exist only because settlement is a
   payment channel. Fiber is load-bearing, not decorative.
2. **Prior-art test:** closest are the five 402 gateway entries (developer plumbing, not consumer
   products), Scryve pay-per-read (content, self-funded wallet, no resellers), and OpenRouter
   (developers with API keys). The sentence a judge repeats: "API-key economics for the billions
   who will never own an API key — and the person who sells them airtime today earns the margin
   that sells them AI." See `knowledge/prior-art.md`.
3. **Judge-taste test:** July's winners were complete, narrowly scoped, working demos with one
   novel element and a published evidence trail; the overall winner (Clasp) was scoped/capped/
   revocable spending authority — Araknet's prepaid answer balance is exactly that concept as a
   consumer product. December adds VC-style scoring; Araknet's unit economics, TAM and GTM
   sections are already drafted from primary sources. See `knowledge/past-winners.md`.

## Scope (fixed)

In:

- Three fnn v0.10.1 nodes on CKB Pudge testnet: paymaster (user balances), AI-service, reseller.
  Private direct channels only.
- Backend: per-answer billing loop (invoice with question/answer hash in description → pay →
  poll to Success → release), SQLite ledger keyed on payment_hash written BEFORE paying,
  startup reconciliation, reseller split per answer, refund of unused balance.
- Real LLM answers via a provider-agnostic adapter (Anthropic or any OpenAI-compatible
  endpoint; budget-tier model per PRD unit economics). No supply lock-in — the roadmap routes
  each question to the cheapest capable model.
- Web chat UI: streaming answers, "answers left" balance, top-up (real testnet funds behind a
  simulated-fiat button, labeled), receipts view.
- Evidence pack: funding-tx links, receipts export, verify script (recompute preimages),
  failure lab (kill/reconnect no-double-charge, balance exhaustion, daemon restart), measured
  latency, three-party reconciliation (user spend = service receipts + reseller receipts =
  channel deltas), one cooperative channel close with explorer link.
- CKBoost quest fields filled from the PRD + validation evidence; 2–3 min video.

Out (declared future work, never attempted):

- Real fiat on/off-ramps, mainnet, public/multi-hop routing as the billing path, MPP,
  trampoline, watchtowers, mobile apps, model marketplace, reseller onboarding at scale,
  browser-WASM Fiber nodes (two prior demos found them flaky).

## Acceptance criteria (the spec writer turns each into a locked check)

1. From a fresh clone with three running fnn v0.10.1 nodes and ChannelReady channels, `POST /api/ask`
   returns a real LLM answer AND a payment whose payer-side status is `Success`, with the invoice
   description containing sha256(question+answer).
2. Payment settlement (send_payment → Success) median < 500ms over a 20-payment burst; zero
   failures; measured numbers written to `evidence/latency.md`.
3. Idempotency: killing the backend between ledger-write and settlement confirmation, then
   restarting, produces zero duplicate charges for the same (session, message) — proven by an
   independent read of the payee node's invoice list and the channel balance delta, not the
   app's own ledger.
4. Balance exhaustion: when answers-left reaches 0, `/api/ask` refuses BEFORE calling the LLM or
   creating an invoice; a top-up unblocks it.
5. Reseller split: every settled answer produces a second settled payment to the reseller node of
   commission × price; reconciliation endpoint shows user spend = service receipts + reseller
   receipts = sum of channel local_balance deltas (independent source: list_channels on each node).
6. `node scripts/verify.mjs` recomputes sha256(preimage) == payment_hash for every receipt in the
   export and exits 0; a tampered receipt makes it exit non-zero.
7. Refund: cash-out returns the unused balance; ledger and channel state reconcile after.
8. Fresh-clone test (`npm run check:fresh`) passes; README commands run as written.

## Demo script (3 minutes)

1. (0:00) One line on screen: "A card payment costs 30¢. An AI answer costs half a cent. That's
   why 95% of daily AI users have never paid a cent." Show the live app.
2. (0:20) Top up ~50¢ of testnet value via the labeled simulated-fiat button → balance shows
   "100 answers".
3. (0:40) Ask three real questions. Answers stream; balance ticks 100 → 97; a payment-feed panel
   shows each settlement with its latency (~hundreds of ms) and the reseller's cut arriving in
   the same second.
4. (1:30) Kill the backend mid-answer on camera; restart; re-ask — receipts show zero duplicate
   charges (failure lab excerpt).
5. (2:00) Exhaust the balance → graceful stop → top-up unblocks.
6. (2:20) Open the reconciliation panel: user spend = AI-service receipts + reseller receipts =
   channel deltas, with explorer links to the funding txs.
7. (2:45) Cooperative channel close; the closing tx appears on the Pudge explorer. Close line:
   "Prepaid airtime brought calls to five billion people who would never sign a contract.
   Araknet does that for intelligence."

## Risks

- **fnn v0.10.1 landmines** (restart-with-TLC-in-flight force-close #1791; v0.11-rc contamination
  #1796; RPC 429 #1742): mitigations are already in the runbook and partially in code; the
  restart drill is a check, not a hope.
- **"Just another 402 demo" perception**: killed by the differentiation table (consumer vs
  plumbing) and the reseller split no gateway entry has.
- **Harness rule 1 (no fakes)**: no FIBER_MOCK / LLM mock in product dirs — demo and dev run
  against real testnet nodes and the real Claude API; test doubles live only under tests.
- **Solo-team penalty**: Best Team prize and post-event VC support require a team — human
  decision to add at least one teammate before submission.
- **Time**: ~6 working days left. Cut lines, in order: refund flow → reseller node (keep split
  in diagram, lose criterion 5) → streaming answers. Never cut: failure lab, verify script,
  video, early submission.
- **CKBoost required fields are already open**: filling them is a human+packager task this week,
  not submission day.

## Human gates

- [ ] Approve this brief
- [ ] Register on CKBoost
- [ ] Review, record voiceover, submit by Sat, 19 Dec 2026, 00:59 (Lagos)

## Amendment 1 (2026-12-13, by the human)

Added to scope, to give consumers concrete reasons to choose Araknet over a subscription
chat app. Decisions: documents means both kinds below; each model has its own price.

- **Model choice with a price per model.** The consumer picks from models the operator has
  added; each costs a whole number of answers that the operator sets (for example Quick = 1,
  Deep = 3, where Deep is the same model with thinking switched on). The answer's channel
  payment is price × answers, so variable per-answer pricing settles exactly over Fiber.
  This is not the "model marketplace" listed under Out: the operator curates the list.
- **Links look like links** in answers and open in Araknet's side panel, not a new tab:
  a reading view fetched and cleaned by Araknet's server, or the live page where the site
  allows embedding, with "open original" as the fallback.
- **Documents in the side panel**: linked documents (PDF) open in the panel, and the AI can
  write a document (CV, letter, report…) that opens in the panel to read, copy, download or
  print.

The eight acceptance criteria and locked checks are unchanged; the default model keeps a
price of 1 answer.

## Amendment 2 (2026-12-13, by the human)

- **Ask about this page.** From the side panel, the user can ask Araknet about the page that
  is open (summarize it, list key points, or any question). Araknet's server reads the page
  the same way as the reading view and gives its text to the model with the question. It is
  charged like any question: the selected model's price in answers, settled over Fiber, and
  the receipt binds the page address into the question hash.
- **Panel refinements:** the side panel can be resized and expanded to the full width; sites
  open in the Live view when they allow embedding; a browser-style bar (address, reload,
  copy link, loading bar); PDFs render in Araknet's own viewer instead of the browser's.

## Amendment 3 (2026-12-14, by the human)

- **Position.** Araknet is "Top AI, by the answer.": top models (Claude, GPT, Gemini) one answer
  at a time, bought like pulsa — no subscription, no card, no crypto on screen — with the reseller
  paid per answer over Fiber. The tagline "Pay per thought" is retired. Prior art now includes
  Meter and Meterline (consumer AI chats on Fiber that show CKB and need a Fiber node), so the
  brief's "nobody built the consumer product on top" no longer holds; see
  `knowledge/prior-art.md` and `knowledge/win-plan.md`.
- **Top-model roster.** Premium models are added with prices in answers set from measured cost
  per answer.
- **Starter answers.** A new visitor gets 3 free answers, paid by the operator and rate-limited.
- **Proof in the app.** A Verify button checks a receipt in the browser (sha256(preimage) =
  payment hash), and a public read-only status panel shows the nodes, channels, the last settle
  time and whether the books balance.
- **Local prices and reveal.** Answer packs show rupiah and rupee prices (the top-up stays
  simulated fiat and says so), and a paid answer is revealed progressively on screen.
- **Ways into CKB (decided 2026-12-14, built after the Dec 14 freeze, before submission).**
  The consumer still never needs crypto; these are optional doors into the ecosystem.
  - *Pay with your own Fiber wallet:* a crypto user can buy answers by paying a Fiber invoice
    from their own node or wallet; the answers are credited when the invoice is paid.
  - *Take your balance with you:* a user can cash out unused bought answers to their own Fiber
    wallet by giving an invoice for the exact amount (a plain CKB address can't work: an
    on-chain cell needs at least 61 CKB). Because rupiah top-ups are simulated on testnet,
    these payouts are capped per user and per day. Starter answers are never paid out.
  - *A real outside reseller:* at least one reseller node is run by someone outside the team on
    their own machine and earns its commission per answer over Fiber (keysend, so no access to
    their node is needed).
  - These need the paymaster node to be public (a hosted server). The books check is extended
    so money that leaves or enters through outside channels is accounted for, never hidden.

## Amendment 4 (2026-12-15, by the human)

- **Two ways to pay with your own Fiber, both optional.** Rupiah packs stay the default and need
  no crypto. The "pay with your own Fiber wallet" door from Amendment 3 becomes two doors, kept
  apart from the rupiah buying flow:
  - *Already run a Fiber node?* For people with their own node: the invoice is shown as a QR
    code with a copy button, the exact command to pay it, and our node's public address. The
    same screen takes their invoice for a cash-out.
  - *A Fiber wallet in your browser.* For crypto users without a node: Araknet runs a Fiber
    node inside the page (`@nervosnetwork/fiber-js`, the same v0.10.1 as our nodes). Its keys
    are made and kept in the user's browser, never sent to us. The user funds it with testnet
    CKB, by sending from a CKB wallet they connect (JoyID, MetaMask, UniSat, OKX… through the
    CCC connector, which asks them to confirm in that wallet) or from the faucet. It then
    opens a channel to our paymaster, buys answers by paying our invoices from that channel,
    takes cash-outs back into it, and can close it to return the CKB on chain.
- **The paymaster accepts browser connections.** It also listens for WebSocket connections,
  served as secure WebSocket (wss) behind the site's HTTPS. Browser channels count as outside
  channels in the books, like any other.
- **Testnet only.** The paymaster funds its side of each accepted channel from its own testnet
  CKB, so the number of browser channels is capped and says so when full.
