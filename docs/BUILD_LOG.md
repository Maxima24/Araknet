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

## Day 3 (evening) — Dec 13: Amendments 1 and 2, after the owner tried the product

The owner used the app and asked for changes. Each one was written into the approved brief as
an amendment (`harness/BRIEF.md`) before any code, as the harness requires. The eight locked
acceptance checks did not change.

**Amendment 1: a price per model; links and documents open inside Araknet** (commit
`91b5e10`).
- **Price per model.** Each model in the picker costs a whole number of answers set by the
  operator, and the default model must cost 1 so the locked checks keep their meaning.
- **One payment per reply.** A reply from a 3-answer model is one Fiber payment of 3× the
  answer price, with a 3× reseller commission. The debit comes from the payment's stored
  amount, so crash recovery debits exactly what was paid. A short balance is refused before
  any cost, saying how many answers are needed and how many are left.
- **Verified live:** a 3-answer reply settled in 279 ms. The follow-up was refused with
  nothing charged, and the books stayed balanced.
- **Reader.** Links and PDFs in answers open in a side panel. Araknet's server fetches them
  only from public addresses: it checks DNS itself on every redirect, so a link can never
  reach the Fiber nodes' RPC. Pages are cleaned with Mozilla Readability and DOMPurify and
  shown in a sandboxed frame.
- **AI-written documents** (a CV, a letter) open in the same panel to copy, download or print.

**Amendment 2: ask about this page; a better panel** (commit `56b5dd9`).
- **Ask about this page.** From the side panel, the user can ask about the page that is open.
  After the balance check and before the model, the server reads the page through the same
  guarded reader and gives the model its text: up to 12,000 characters, marked as material to
  read, never as instructions to follow. It is charged like any question, and the receipt's
  question hash covers the page address.
- **Verified live:** a question about Wikipedia's Lightning Network page cost 1 answer and
  settled in 242 ms. A PDF was refused with nothing charged.
- **The panel** can be resized, expanded to full width, and shows sites live when they allow
  it, with a browser-style bar. PDFs render in Araknet's own viewer (`pdfjs-dist` 6.5.438,
  exact pin, with no `eval` or `new Function` in the shipped code).
- Both commits passed the clean-clone test (`evidence/fresh-clone.md`).

**A rival found, and a claim withdrawn** (commit `ff74c27`). A read-only scan of the field
found Meter and Meterline: consumer AI chats on Fiber, both live. Araknet is therefore not the
first consumer pay-per-answer AI chat on Fiber, and the README and brief no longer say so.
The scan, a market pass and a plan are in `knowledge/prior-art.md` and `knowledge/win-plan.md`.

## Day 4 — Dec 14: a new position, top models, proof inside the app (Amendment 3)

**Why the position changed.** Since Aug 2026, everyday text AI is free and unlimited for
ChatGPT's free users, so a cheap budget answer is no longer a product. What still sits behind
a subscription is the top models. The owner adopted "Top AI, by the answer.": top-model
answers, one at a time, bought in rupiah like pulsa, with the reseller paid per answer over
Fiber. The tagline "Pay per thought" was retired, because another Fiber AI chat uses it.

**Prices set by measurement, not guesswork.** Six everyday questions went to each candidate
model through Araknet's own model code, with the production cap of 1,536 output tokens: 36
answers in all. The table in `knowledge/business-case.md` gives the cost per answer of each
model. The prices in answers were then set so a typical answer clears about 50% margin after
the reseller's 10%:

| Model | Price | Median cost per answer (measured) |
|---|---:|---:|
| Claude Haiku 5.5 (new default) | 1 answer | $0.0003 |
| GPT-6.2 Sol | 5 answers | $0.0035 |
| Claude Sonnet 5.5 | 5 answers | $0.0082 |
| Gemini 4 Neon | 7 answers | $0.0119 |
| Claude Opus 5.5 | 10 answers | $0.0190 |

**What was built** (commit `6c963ab`):
- **Starter answers.** A new visitor gets 3 answers once, paid by the operator. They are
  limited per network address (20 a day) and in total (500 a day), and they are never
  refunded: a cash-out pays back bought answers only.
- **Verify in the browser.** Proof & Receipts has a Verify all button: the browser recomputes
  `sha256(preimage)` for each receipt and compares it with the payment hash. It is the same
  check as `scripts/verify.mjs`. A receipt altered on purpose showed as not matching.
- **A public status page.** `/status` reads the three nodes live (online, channels ready),
  shows the last and median settle times, and reports whether the books balance. It is
  read-only and shows no operator data.
- **Local prices.** Answer packs and the model picker show rupiah, with a rupee option, from
  one constant: 1 answer = Rp90 = ₹0.45. The top-up is still simulated and says so on screen.
- **The answer appears word by word** once it is paid. The payment itself is unchanged.
- **New tests:** 5, for starter answers (51 backend unit tests in total at this commit).
- **Checks:** the full suite passed 15 / 0, including from a clean clone
  (`evidence/fresh-clone.md`).

**A correction found in review.** An older line in the answer drawer said answers were
"cryptographically verified on-chain". That overstated it: payments inside a channel are
off chain. The line was replaced with what is true: the browser checks the receipt.

**Decided the same day, built next: ways into CKB.** The consumer still never needs crypto,
but a crypto user will be able to pay from their own Fiber wallet or cash out to it. An outside
reseller will run their own node and be paid per answer by keysend. All three need a public
node, so they come with the hosted deployment.

## Day 5 — Dec 15: outside nodes, a wallet in the browser, a panel that opens more

- **An outside Fiber node** connected to the public paymaster, opened its own channel, paid
  for answers, cashed out and earned reseller commission by keysend (`evidence/outside-node.md`).
- **A Fiber wallet in the browser** (`/wallet`): fiber-js runs in the page, is funded from
  JoyID, MetaMask, UniSat or OKX, opens a channel with Araknet, buys answers and is paid back,
  then closes on chain (`evidence/browser-wallet.md`).
- **No commands anywhere in the app.** Paying in CKB is a QR code, a copied invoice or the
  browser wallet; terminal instructions moved to the README for node operators.
- **Found by testing in Safari:** the wallet page could stop checking its own node, so a
  channel looked stuck while it was opening. Every node call now has a time limit, the page
  checks again when it comes back into view, and a Reconnect appears after a long gap. The
  wallet also starts faster: its node dials Araknet first, fiber-js is fetched while the
  person is still on the way to the page, and the page checks every second until connected.
  Measured on two fresh browsers: connected about 8 s after Create, down from about 11 s.
- **The side panel opens more links.** A live site that hasn't loaded in 8 s is replaced by
  Reader on its own. Pictures, video and sound files play from the site; YouTube and Vimeo
  links play in their own players. A page our server is turned away from can still be shown
  from the site, in one click. After the wallet page, which is isolated so fiber-js can run,
  the app reloads the next page so other sites' frames are not blocked.
- **Channel openings: Araknet's part halved, and the wait is shown step by step.** Traced
  openings showed two things. Fiber downloads the 2.3 MB genesis block for every funding
  transaction, and each opening makes about 60 chain calls one after another.
  `infra/ckb-rpc-cache` now answers from memory the genesis block, other fixed chain facts and
  the chain tip. Everything else goes to a faster public node. Click to funding transaction
  sent went from 19–26 s to about 11 s. The other 7 CKB blocks did not change: CKB proposes the
  transaction, commits it 2 blocks later, and Fiber waits 4 confirmations. The wallet page used
  to say "Signing" during that whole wait. It now ticks off checkpoints with proof from the
  chain: the transaction, its block, each confirmation, and CKB's latest block. Thirteen
  traced openings are in `evidence/timings.md`.
- **Answers no longer stop mid-sentence.** A detailed summary from GPT-6.2 Sol stopped at its
  1,536-token ceiling and was shown as complete. The ceiling is now 8,192 tokens. An answer that
  still reaches it says so in a line at the end.
- **The side panel opens nearly every kind of link (Dec 16).** A probe of 39 kinds of links
  found 15 that ended at "open in a new tab": TikTok, Instagram, Maps, Word, Excel, PowerPoint,
  CSV, JSON, raw text, sites that turn servers away, apps, and a 36 MB PDF. Word and Excel
  links were worse than refused: the panel framed them, so the browser downloaded them. Now
  links to 20 platforms open in their own players, Office files in Microsoft's viewer, text
  files as tables, tidied JSON or formatted Markdown, and refused sites as the Internet
  Archive's copy. Apps show a card from their own meta tags. PDFs stream through up to
  100 MB.
- **A refused site says so at once (Dec 16).** On the hosted site the Archive's copy took 7–13 s,
  so Medium failed outright and others sat on a blank loading bar. The first answer now comes in
  about 1–3 s, says the site turned the reader away and when the Archive saved its copy, and
  the panel shows a seconds count while it fetches the copy. Result: 38 of 39 kinds of link open
  inside the panel (was 24); the 39th, a web app, gets a card (`evidence/timings/side-panel-probe-after.txt`).
  When the Archive's closest copy is an empty page (NYT's often are), the reader asks the
  Archive's index for the latest good one.
- **Checked in a browser (Dec 16).** Screenshots of each new view on the hosted site
  (`evidence/timings/side-panel-dec16/`) found three more things, all fixed:
  - Word, Excel and PowerPoint never rendered: the viewer loads the file by posting a form inside
    its frame, and our sandbox didn't allow forms. The link probe had counted them as opening,
    because it can only check the page's rule. They render since commit 96fae4b.
  - Even then the viewer is white and blank for 8-20 s, so the panel now says it is opening the
    file, with a seconds count.
  - A CSV that starts straight with data had its first row styled as column names. Now a header
    is shown only when the first row looks like one.
- **YouTube stays inside Araknet (Dec 16).** Asked why YouTube "carries judges away to another
  tab". Video links already played in the panel, but three other paths left Araknet:
  - a YouTube search link ended at "Open in a new tab";
  - a channel link showed an empty page;
  - a link to a video that doesn't exist, which models sometimes write, showed YouTube's "Video
    unavailable", whose only button opens YouTube.
  Fixes: searches, channels and hashtags now come back from the reader as a list of videos
  (`backend/src/youtube.js`), and picking one plays it in the panel. A video link is checked with
  YouTube while its player loads; a missing one is replaced by the videos matching the link's
  words. The model is also told to link a video as a YouTube search unless it knows the exact
  address. Lists take 0.5–1.0 s, the check 0.5 s (`evidence/timings/youtube-live.txt`).
- **Across sites (Dec 16).** Asked which other sites have Devpost's problem, to fix it across
  the board. A survey of 113 popular sites through the live panel
  (`scripts/timing/site-survey.mjs`) found about 40 behind bot checks (Cloudflare, DataDome,
  Akamai, PerimeterX, Vercel), and 20 more the reader fetched but got next to nothing from
  (front pages and pages built by scripts). Real content went from 68 to 89 sites and dead
  ends from 21 to 9 (`evidence/timings/site-survey-after.txt`):
  - a page that is a list of links shows its headlines (`backend/src/outline.js`), from the
    page or from its Archive copy; with no list, the site's card;
  - Stack Exchange, npm and Medium from their own open copies (`backend/src/feeds.js`); RSS
    and Atom links as lists;
  - bot checks sent as ordinary pages, and 404/406/410, ask the Archive; Reddit from old
    Reddit's copies; bigger Archive copies;
  - a refused site that doesn't forbid frames (the CKB explorer) shows live in the panel.
  Still dead ends: Quora, Upwork, Britannica, Amazon, FT, two apps, and whatever the Archive
  fails to answer on the day.
- **Devpost (Dec 16).** Asked to make devpost.com/hackathons, which "turned Araknet away",
  work. Devpost shows servers a Cloudflare bot check instead of every page, and refuses framing;
  Araknet doesn't get past bot checks. The Archive's copy of the list was only Devpost's menu.
  Devpost's public feed (the one its own list is built from; robots.txt allows every reader)
  answers, so the list now comes from there as cards (0.6–0.9 s), and a hackathon whose page the
  Archive doesn't hold shows its details from the feed (3.4–4.3 s). The panel now passes a link's
  words to the reader, which is how a short address like devwoc.devpost.com is found. Archive
  copies that are only a menu are no longer shown as the page.
- **The business case at scale (Dec 16).** `scripts/business/scale-model.mjs` computes profit at
  1,000 to 10 million users from the measured cost per answer: a 53–56% margin at every size,
  break-even at about 50 users. It also showed that the new 8,192-token ceiling lets a long
  top-model answer cost more than its price, so length pricing is proposed. The investor case
  and vision are in `knowledge/investor-case.md`; the deck gained two slides (scale, vision).

## Results

| What | Result | Evidence |
|---|---|---|
| Acceptance checks | 8 of 8 product checks pass, from a clean clone too | `checks/product/`, `evidence/fresh-clone.md` |
| Settlement speed | median 108 ms, p95 251 ms, 20 of 20 succeeded (latest burst) | `evidence/latency.md` |
| Receipts | 313 real payments, all verify offline | `evidence/receipts.json`, `scripts/verify.mjs` |
| No double charge | backend killed mid-payment and restarted: one charge | `scripts/failure-lab.mjs`, check 03 |
| Books vs nodes | ledger totals equal channel movements reported by the nodes | `GET /api/reconcile`, check 05 |
| On chain | 4 channel fundings, 1 cooperative close with exact payout | `evidence/onchain.md` |
| Unit tests | 51 pass (at commit `6c963ab`) | `backend/test/` |
| Cost per answer | 5 models measured on 36 answers; every top model clears ~50% on a typical answer | `knowledge/business-case.md` |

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
- **A page question on a top model can cost more than it earns** when both the page and the
  answer are at their maximum length (`knowledge/business-case.md` §4). Typical page questions
  are profitable.

## Still to do before submission

Public demo URL (the hosted deployment, which also makes the paymaster node public), the
ways into CKB from Amendment 3, public repository, user validation with real people, the
CKBoost fields (drafted in `submission/ckboost-answers.md`), the demo video (script in
`submission/video-script.md`), and the two attestations that only the team can sign.
