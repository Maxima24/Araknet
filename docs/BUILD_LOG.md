# How Araknet was built

A step-by-step record of building Araknet during the Show Me the Use Case: Fiber Network
Product Hackathon (Dec 4–18, 2026): what we did, why, what broke, and how we fixed it. Every
number here comes from a file in `evidence/` or from the git history (`git log --reverse`).

## The idea in one paragraph

Most people who use AI chat need it a few times a week, not enough to justify a $20 monthly
subscription, so they either pay for capacity they don't use or don't pay at all. A single
AI answer costs a fraction of a cent to produce, but a card payment can't go that low (the
fixed fee alone is about 30 cents). Araknet charges per answer instead: the user buys a pack
of answers, and each answer is paid for separately over a Fiber payment channel on CKB. The
user never sees a wallet, a token or a fee. They see "answers left".

## How one answer is paid for

1. The user asks a question. The backend checks the balance first: with zero answers left
   it refuses before spending anything on the AI model or the network.
2. The AI model answers.
3. The backend creates an invoice on the AI-service node. The invoice description holds
   `sha256(question + answer)`, so the payment is tied to that exact answer.
4. Before paying, the backend writes the charge into its ledger, keyed on the payment hash
   and on (session, message number), so a crash can never lead to paying twice.
5. The paymaster node pays the invoice over its channel to the AI-service node. The answer
   is shown once the node reports the payment as `Success`.
6. A second payment sends the reseller its 10% commission over its own channel.
7. The preimage of each payment is a receipt: anyone can check
   `sha256(preimage) == payment_hash` offline with `scripts/verify.mjs`.

Price on testnet: 0.1 CKB per answer, of which 0.01 CKB goes to the reseller.

## Day 1 — Dec 11: from empty repo to live payments

**Ground rules first.** The repository starts with a check harness: an approved brief
(`harness/BRIEF.md`) with eight acceptance criteria, a technical spec (`docs/SPEC.md`), and
eight checks (`checks/product/`) locked by checksum before any product code was written, so
the bar could not be moved later to fit the code. The checks verify through the Fiber nodes
and the HTTP API directly, not through the backend's own code.

**Backend.** Six modules, each with one job: config, the Fiber RPC client, the SQLite ledger,
the LLM adapter, billing (the only module that moves money), and a thin HTTP server. Plus the
operational scripts: open channels, latency burst, failure lab, export receipts, verify
receipts. Key choices:

- *The app creates each payment's preimage itself* (sha256), so receipts can be verified
  with any tool, not only with Fiber software.
- *Ledger before payment*: the charge row is written before the payment is sent, and a
  startup reconciler finishes any payment that was in flight when the process died.
- *Private, direct channels*: paymaster → AI service (answers), paymaster → reseller
  (commissions), AI service → paymaster (refunds). No routing through third parties.

**Nodes.** Three fnn v0.10.1 nodes (version pinned; the v0.11 release candidates were
avoided on purpose) on CKB Pudge testnet, each funded with 10,000 CKB from the public
faucet. Scripts exist both for a Linux server (`infra/setup-nodes.sh`, systemd) and for a
Mac (`infra/run-local-nodes.sh`). Node keys are encrypted at rest.

**Channels opened**, all four funding transactions confirmed on chain between 10:51 and 11:00
UTC (blocks 23351227–23351306; links in `evidence/onchain.md`). Problems hit and fixed:

- Opening channels in parallel failed: a freshly funded wallet has a single coin to spend, so
  concurrent funding transactions collided. The script now opens them one at a time.
- `send_payment` rejected the timeout until it was sent as a hex string.
- A brand-new node could not connect to its peers by public key alone. The node scripts now
  record each node's address and the channel script connects with it.
- The paymaster → reseller channel was opened twice by mistake. Both channels stayed in
  use until the duplicate was closed on Dec 13 (below).

**First proof.** A burst of 20 real payments settled with a **median of 111 ms**, zero
failures (the bar in the brief was 500 ms). Reconciliation balanced: what the ledger says
was spent equals what the nodes report moved.

**Unit tests.** 24 tests at first (32 today), with no network and no test doubles: a real
SQLite database in temporary files and the real verify script. They cover the worst cases:
duplicate charges blocked by the database schema, a refusal at zero balance before any cost,
a replayed charge returning the stored answer without paying again, tampered receipts failing
verification.

**AI models.** The LLM layer started with one provider, then became a list of providers
managed from the operator dashboard: Anthropic or any OpenAI-compatible API, each with its
own key, model and on/off switch. Keys stay on the server in a file that is never committed.
The public API only exposes model names.

**Frontend.** It went through four shapes on day 1, following the owner's direction:

1. A single-page chat with per-answer receipts and the balance.
2. Split into an interface pass and an "invisibility" pass that removed every trace of
   payment machinery from the consumer screen: no hashes, no CKB amounts, no raw errors.
   All technical detail moved to a separate proof page for judges.
3. A Next.js app (App Router, TypeScript, Tailwind) arranged like the owner's existing
   storefront project.
4. Rebuilt screen by screen to the owner's design prototype (13 screens), then compared
   against the approved reference images in a screenshot loop until they matched. The
   spider artwork is taken from the prototype file unchanged.

Then design passes on the landing page, motion, and brand: curved silk threads instead of
straight lines, cobweb corners, a navigation bar hanging from a thread. One bug from this:
the dev server reported "1 Issue", which turned out to be a real hydration error. SVG
coordinates computed with trigonometry differed in the last decimal place between the server
and the browser. Rounding fixed it.

**Chat.** Redesigned so a failed answer shows a quiet "Try again" card that re-sends on the
same unused message slot, so retrying never charges twice. Verified with a funded test user:
no charge on any failure.

## Day 2 — Dec 12: positioning and a build fix

- **Copy:** the landing page now argues the core thesis directly: subscriptions are priced
  for heavy users; most people ask in bursts; with Araknet there is nothing to cancel.
- **Build fix:** each production build overwrote the files the running dev server used,
  turning the app into errors three times. Production builds now go to a separate folder.

## Day 3 — Dec 13: real model, green board, clean-clone test, on-chain proof

**Real model.** DeepSeek (`deepseek/deepseek-v4.1-flash`) through OpenRouter, added from the
admin dashboard. The first long question failed with an empty answer: the model "thinks"
before answering by default, and OpenRouter counts that thinking against the answer's length
limit. Requests through OpenRouter now ask for no thinking (falling back to minimal thinking
for models that require it). The same question then returned a 4,619-character answer in
5.4 s, with its payment settled in 264 ms. The frontend's 10-second wait limit was raised to
90 seconds for slower models.

**All seven live checks passed** for the first time with a real model: answer and settle,
latency, no double charge after killing the backend mid-payment, balance exhaustion, reseller
split, receipt verification, refund.

**Clean-clone test** (`npm run check:fresh`: clone the repo into an empty folder, install as
the README says, run everything). It took three attempts, recorded in
`evidence/fresh-clone.md`:

1. Install only set up the empty root package, so the backend could not load its libraries.
   Fixed: one `npm install` now installs the backend and frontend from their lockfiles.
2. The clone's latency burst made 20 real payments over the shared channels but recorded them
   in its own empty ledger, so the main ledger no longer matched the nodes. Fixed by pointing
   the clone at the deployment's ledger and model settings. The 20 payments were confirmed as
   `Success` on the paymaster node, each with its preimage, and imported into the main ledger
   after a backup. The books balanced again.
3. Passed.

**On-chain proof** (`evidence/onchain.md`): all four funding transactions published and
checked against a public CKB endpoint that is independent of the one our nodes use. Then the
duplicate reseller channel was **closed cooperatively**. The closing transaction paid the
reseller exactly 100.23 CKB: its 100 CKB reserve back plus the 0.23 CKB it had earned in
commissions through that channel. The paymaster got the rest minus a 528-shannon fee.
Reconciliation was then changed to count a cooperatively closed channel at its final
balance, as reported by the node. A force-closed channel is deliberately not counted, so it
would show as unbalanced rather than be hidden. After the close, all eight product checks
passed again.

**Evidence clean-up.** The latency file said its payments were in the receipts export when
the export was out of date. The receipts were re-exported and the script reworded so it
never states that before it is true.

## Results

| What | Result | Evidence |
|---|---|---|
| Acceptance checks | 8 of 8 product checks pass, from a clean clone too | `checks/product/`, `evidence/fresh-clone.md` |
| Settlement speed | median 108 ms, p95 251 ms, 20 of 20 succeeded (latest burst) | `evidence/latency.md` |
| Receipts | 313 real payments, all verify offline | `evidence/receipts.json`, `scripts/verify.mjs` |
| No double charge | backend killed mid-payment and restarted: one charge | `scripts/failure-lab.mjs`, check 03 |
| Books vs nodes | ledger totals equal channel movements reported by the nodes | `GET /api/reconcile`, check 05 |
| On chain | 4 channel fundings, 1 cooperative close with exact payout | `evidence/onchain.md` |
| Unit tests | 32 pass | `backend/test/` |

## What is real and what is not

Everything after the "Top up" button is real: testnet CKB, real Fiber channels, real AI
answers, real receipts. The top-up itself is simulated: it adds answers without charging a
card. See the REAL vs SIMULATED table in `README.md`.

## Known limits, stated plainly

- **One operator runs all three nodes.** The paymaster, AI service and reseller nodes all run
  on our machine, so the reseller split is real money movement but not yet between
  independent parties. Next step: the reseller node on separate infrastructure run by
  someone else, paid by public key only (keysend), so the reseller never has to trust our
  books.
- **Testnet only.** No mainnet, no real fiat on-ramp.
- **The clean-clone test reused this machine's nodes, ledger and model settings.** These are
  deliberately not in git (the model settings contain an API key). A new deployment creates
  its own with the setup scripts.
- **No user validation yet.** Tests with real people are planned before submission.

## Still to do before submission

Public demo URL, public repository, user validation with real people, the CKBoost fields,
the demo video, and the two attestations that only the team can sign.
