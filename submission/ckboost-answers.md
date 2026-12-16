# CKBoost answers: Araknet (draft for the team to review and paste)

**Fill in before submitting:**
- `<VIDEO_URL>`: the demo video link (YouTube or similar; CKBoost asks for a link, not an upload)
- `<REPO_URL>`: the public repository (after the team approves publishing)
- **[TEAM]** fields: only the team can answer these
- **[VALIDATION]** fields: results of the Dec 15–16 user tests

The fields and their wording come from the CKBoost campaign's own quest definitions (Quest 2:
15 subtasks; Quest 3: 4 subtasks). Every number below has a source in the repository: the
evidence files in `evidence/`, the measured costs and market figures in
`knowledge/business-case.md`, and the market notes it cites.

---

## Quest 2: Project details

### Team update **[TEAM]**
> Please list all members of your team if there are any changes from the Registration quest...
> If you are a single-person team, write N/A (we strongly advise you to bring someone onto
> your team).

_[TEAM] Names, what each person contributes, how the skills complement each other. There is a
Best Team prize, and a team is required for post-hackathon support._

### Team name **[TEAM]**
_[TEAM] e.g. "Araknet", or N/A._

### Project overview
Araknet is an AI chat that sells top-model answers (Claude, GPT, Gemini) one at a time, bought
in rupiah the way people buy pulsa. It is for people in Indonesia, and next India, who use free
AI every day but won't pay a monthly subscription for the times an answer really matters. A user
buys a small pack of answers, picks a model (a quick answer costs 1, a top-model answer 5–10),
and asks. Each answer is paid for separately over a Fiber payment channel. The counter that sold
the pack earns 10% of every answer as its own Fiber payment. Users see "answers left", never a
wallet, a token or a fee. They can check every receipt themselves, get unused answers refunded,
and try 3 answers free.

### Problem or pain point
Everyday AI is free now: ChatGPT made text chat unlimited for free users in Aug 2026. The best
models are not. Claude Opus, GPT-6.2 Sol and Gemini 4 Neon sit behind subscriptions that come
in one size, monthly. In Indonesia, ChatGPT Plus is Rp349,000 a month, 7.8× what the average
Telkomsel customer spends on their phone in a month (Rp44,900). In India, ChatGPT Go at ₹399 is
1.8× Jio's monthly ARPU. Yet most people need a top model only sometimes: after GPT-5, only 7% of
free users and 24% of paying users used reasoning models daily. So they do without. A student
rewriting a CV, or a freelancer checking a contract, gets the free model's answer when one good
answer would have been worth paying for.

Today people either share accounts, rely on a free year from a telco bundle that ends, or
accept a worse answer. Only 1–2% of the SEA-6 population pays for generative AI (Bain e-Conomy
SEA 2026), even though 243M people there use it.

### Value proposition
Get the best AI answer when it matters, for the price of one answer (Rp450–900), from the shop
where you already buy pulsa, with nothing to subscribe to, cancel or install.

### Target audience
Students and freelancers in Indonesia, and next India, who use free AI daily, already buy
prepaid airtime, and want a top-model answer a few times a week: a CV, a cover letter, a
contract, homework, a business plan. Through them, the second customer is the counter or agent
(a pulsa shop, a BRILink agent, a Toko SRC store) that earns 10% of every answer its customers
buy.

Not for: heavy daily users of top models, for whom a subscription is cheaper; developers who
want an API (OpenRouter serves them); people who want to hold crypto. Araknet never asks for it,
though a crypto user can optionally pay from their own Fiber wallet.

### Market research and size
Desk research, with sources, dates and reliability tags, is in `knowledge/business-case.md` and
the notes it cites:
- 243M generative-AI users in SEA-6, 58% of the working population; only 1–2% of the population
  pays (Bain e-Conomy SEA 2026, Oct 2026).
- Top-model subscriptions cost 1.7–9.1× monthly phone ARPU in Indonesia and India. Telcos sell
  AI through the pulsa channel only as subscriptions or time-limited giveaways (Telkomsel
  ChatGPT Go vouchers from Rp50,000; IM3 and Tri with 6 months of Gemini AI Plus).
- Distribution exists: 1.06M BRILink agents in 60k+ villages, and 250,000+ Toko SRC stores.
- We measured cost per answer: 36 answers across 5 models through our own code (below).

Sizing. The assumptions are ours and labelled. A "light top-model user" asks 3 Sonnet-class
answers a day, which is 450 answers a month: Rp40,500 (~US$2.20).
- **TAM:** 243M SEA-6 AI users. At the light-user spend that is ~US$6.4B a year, an upper bound
  and not a forecast.
- **SAM (Indonesia first):** ~1.31M counters (BRILink + Toko SRC). Assuming 30 occasional
  buyers per counter, that is ~39M buyers and ~US$1.0B a year.
- **SOM (year 1):** 1,000 counters (under 0.1% of the channel) × 30 buyers = 30,000 buyers. That
  is ~US$0.79M in answer sales and ~US$0.45M gross margin after model cost and the reseller's
  10%.

### Competition and differentiation
- **Subscriptions** (ChatGPT Plus and Go, Gemini AI Plus): one monthly size, card or app-store
  billing.
- **Credits** (Poe, OpenRouter): priced for developers and power users, paid by card.
- **On Fiber:** Meter (meter.heclab.xyz) and Meterline are consumer AI chats paid per answer or
  per chunk in CKB, for people who run or get a Fiber node. Blitz and Fiber PayLink are strong
  Fiber builds for other uses.

Our difference, in one sentence: Meter and Meterline sell AI by the CKB to people who run a
Fiber node; Araknet sells top-model answers by the rupiah to people who never will, through the
airtime resellers who already serve them, each paid per answer over Fiber. The full comparison
table, including where they lead, is in the README.

Why now: free tiers took over everyday AI in Aug 2026. What people still can't buy in small
sizes is the top-model answer. Fiber now settles a payment in a median of 108 ms with no
per-payment chain fee, which makes a Rp90 sale with a 10% split to a reseller viable.

Hard to copy: the network of counters that earn per answer. The price per answer is not what
protects us; incumbents can cut prices. The reseller network is, and it is paid automatically
and checkably over Fiber.

### Product-market fit
Assumptions we are testing:
1. People who won't subscribe will pay Rp450–900 for one top-model answer when it matters.
2. A counter will sell answer packs if it earns 10% per answer without paperwork.
3. Users come back: one-off buyers become occasional buyers.

What we will watch for "regular activity beyond incentives": the share of users who buy a
second pack after the starter answers; days between purchases; the share of answers on top
models; reseller re-orders. Starter answers are capped at 3, so returning usage can't be
farmed.

**[VALIDATION]** _Add the Dec 15–16 results here (see "Validation and traction")._

### Validation and traction **[VALIDATION]**
_To fill from the Dec 15–16 tests on `https://51-21-195-212.sslip.io`. Lead with behaviour, not opinions:_
- _Testers: how many, who (students, freelancers, counter owners), where._
- _Questions asked; the share that chose a top model; the share that went past the 3 starter
  answers._
- _"Would you pay Rp450–900 for this answer?" (stated; discount it, and say so)._
- _Counter owners: would they sell packs at 10% per answer? Quote them._
- _Returning within 48 h._
- _Two or three verbatim quotes, one critical._

What already exists (built, not users):
- 8 of 8 locked acceptance checks pass from a clean clone of the repo
  (`evidence/fresh-clone.md`).
- 313 real testnet payments, each with a receipt that verifies (`evidence/receipts.json`).
- A median settle of 108 ms over a 20-payment burst (`evidence/latency.md`).

### User experience, onboarding and go-to-market
**Onboarding:** open the link and 3 answers are already there. No sign-up, wallet or card. Ask;
the answer appears; "answers left" ticks down. To buy more, choose a pack (Rp2,250 / Rp9,000 /
Rp45,000 for 25 / 100 / 500 answers). Every price is shown in answers and rupiah before asking.
Unused answers can be refunded at any time. The technical proof sits in an optional "Proof &
Receipts" area.

**Go-to-market:**
1. **Counters are the channel.** A pulsa shop or agent sells packs like airtime and earns 10% of
   every answer, paid to its own Fiber node as each answer settles. Its acquisition cost is the
   commission we pay per answer sold, with nothing paid up front.
2. **Start** with students and freelancers in one Indonesian city through a handful of counters
   near campuses. Then BRILink and Toko SRC partners. Then India (₹ packs are already built).
3. **Try before buying:** 3 starter answers cost us at most US$0.003 in model fees.

### Revenue model and sustainability
We sell answers at Rp90 each (≈US$0.0049). Margin per answer after the model cost (measured)
and the reseller's 10%:

| Model | Price | Typical margin (measured) | Worst case, priced by length* |
|---|---:|---:|---:|
| Claude Haiku 5.5 | 1 answer (Rp90) | 84% | 74% |
| GPT-6.2 Sol | 5 (Rp450) | 76% | 27% |
| Claude Sonnet 5.5 | 5 (Rp450) | 56% | 27% |
| Gemini 4 Neon | 7 (Rp630) | 55% | 23% |
| Claude Opus 5.5 | 10 (Rp900) | 51% | 27% |

\* Since Dec 15 an answer may run to 8,192 tokens, so it is never cut off mid-sentence. We
propose pricing by length: one answer covers up to 1,000 words, and each further 1,000 words
costs the price again. The worst case is then an answer of exactly 1,000 words
(`scripts/business/scale-model.mjs`). Until that ships, a very long top-model answer can cost
more than its price.

**At scale the margin holds.** Every answer is prepaid, carries its own model cost and its own
reseller cut, and settles with no per-payment fee. So the margin is the same at 1,000 users and
at 10 million: about 53–56% after model cost, the reseller's 10% and collection fees, with light
top-model users (3 Sonnet-class questions a day). Profit before staff is ~US$1,200 a month at
1,000 users and ~US$12M a month at 10 million. Break-even on today's server is about 50 such
users. Infrastructure is 2.7% of revenue at 1,000 users and under 0.3% from 100,000 up
(`knowledge/business-case.md` §5b).

Fiber settlement adds no per-answer fee; channel opening and closing are occasional on-chain
transactions. A light user (Rp40,500 a month) brings ~US$1.24 a month in margin, and the
counter earns ~US$0.22 a month per customer. There are no token incentives: the money is
rupiah for answers.

Known risks to margins: model prices change (they are repriced per model, in answers); long
answers need length pricing (above); and a page question at the maximum page length costs more
on top models, so those will cost 1–2 answers more. Prepaid float and unspent balances help, as
they do for airtime.

### Fiber use and system design
Three Fiber nodes (fnn v0.10.1, CKB testnet): a **paymaster** (holds the prepaid float), an **AI
service** (sells answers) and a **reseller** (earns commissions).

One answer:
1. The user asks. The backend checks the balance first: with too few answers it refuses before
   spending anything.
2. The model answers. The answer is held.
3. The AI-service node issues an invoice for price × answers. Its description carries
   `sha256(question + answer)`, which ties the payment to this exact answer.
4. The ledger records the charge (keyed by payment hash and message), so a crash can never pay
   twice. Then the paymaster pays over its channel.
5. On `Success` the answer is shown, and the reseller's 10% goes as a second Fiber payment.
6. The preimage is the receipt: `sha256(preimage) == payment_hash`, checked offline
   (`scripts/verify.mjs`) or in the browser.
7. Refunds of unused answers are real Fiber payments back. The books are checked live: ledger
   totals must equal the channel movements each node reports (shown on `/status`).

Why Fiber, and not a database: without Fiber, the AI seller and the reseller would have to trust
our books and wait for a monthly payout. With Fiber, each is paid per answer as it happens, with
a receipt anyone can check, and our books are proven against the nodes. A card can't charge
Rp90. Fiber settles it in a median of 108 ms.

Ways into CKB, all working on the live link: a crypto user can open `/wallet`, where the page
runs its own Fiber node (fiber-js, keys stay in the browser), fund it from JoyID, MetaMask,
UniSat or OKX, and buy answers from their own channel or send answers back into it. Someone
who already runs a Fiber node can pay Araknet's invoice from it or cash out to it. A reseller
with their own node is paid per answer by keysend. Proof: `evidence/browser-wallet.md`,
`evidence/outside-node.md`.

### Technical implementation and roadmap
**Stack:** Node.js + Express backend, SQLite ledger (better-sqlite3), fnn v0.10.1 JSON-RPC
(three nodes, CKB Pudge testnet); Next.js 15 frontend; models through OpenRouter
(OpenAI-compatible) or Anthropic directly; Mozilla Readability + DOMPurify for the reader;
pdf.js for documents.

**Works now:** per-answer settlement; a price per model as one payment; the reseller
commission; refunds; crash-safe no double charge (backend killed mid-payment: one charge);
reconciliation; Verify in the browser and offline; the public status page; starter answers;
rupiah and rupee prices; reading links and PDFs in the app; asking about the open page.
**On chain:** four channel funding transactions and a cooperative close that paid the reseller
exactly what the books said (100.23 CKB) (`evidence/onchain.md`).

**Simulated:** only the fiat top-up button. It credits answers without charging a card;
everything after it is real testnet settlement.

**Next:** a reseller app; a public channel with stablecoin pricing; Fiber's hosted LSP so
resellers can run light nodes; a licensed fiat partner for real top-ups; mainnet.

_AI assistance [TEAM to confirm wording]: built with an AI coding assistant inside a check
harness. The scope was approved by the team in a written brief. Locked acceptance checks were
written before the code, and every claim cites an evidence file._

### Security, regulation and key risks
- **Regulation (Indonesia):** crypto is not a legal means of payment (BI/OJK). Araknet sells
  rupiah prepaid service credit, and Fiber is used on the operator side only. Whether
  stored-value / e-money rules apply needs a legal opinion. We say "designed to fit", not
  "compliant". **India:** 30% tax plus 1% TDS on VDA transfers, so the same rupee-credit design
  applies.
- **Custody:** the operator holds the prepaid float, as airtime operators do. Refunds are real
  Fiber payments, so money is not trapped. Channel sizes cap what any one node holds.
- **Payments:** idempotent ledger (no double charge, tested by killing the backend
  mid-payment); answers are shown only after settlement; balance gate before any cost; known
  fnn v0.10.1 issues (#1791 force-close on restart with a payment in flight, #1742 RPC rate
  limits) handled by runbook rules and code.
- **App security:** the page reader fetches public addresses only, with DNS checked on every
  redirect, so it can't reach the node RPC. Pages are sanitized. Page text is treated as
  material, never as instructions. Node RPC is bound to localhost. Keys and API keys are never
  in the repository.
- **Abuse:** starter answers are limited per address and per day; cash-outs to a user's own
  wallet are capped while top-ups are simulated (100 answers per user and 1,000 in total per day).
- **Market risk:** low willingness to pay, telco giveaways, and incumbents adding credits. See
  `knowledge/business-case.md` §8.

---

## Quest 3: Deliverables

### Project pitch
Araknet sells top-model AI answers (Claude, GPT, Gemini) one at a time, in rupiah, through the
pulsa counters people already use: no subscription, card or crypto. Each answer is paid over
Fiber in a median of 108 ms, the counter earns 10% of it as its own payment, and every receipt
can be checked by anyone. It's for the hundreds of millions who use free AI daily but need the
best model only sometimes.

### Demo video
`<VIDEO_URL>`. One complete journey, under 3 minutes (script: `submission/video-script.md`). It
shows the user's view and the Fiber view side by side, and says out loud that the top-up is
simulated.

### Hosted demo and testing instructions
`https://51-21-195-212.sslip.io`. No sign-up needed. A 2-minute path for judges:
1. Click **Start asking**: 3 answers are on us.
2. Ask with **Claude Haiku** (1 answer); "answers left" goes 3 → 2. Click **Verified response**,
   then **Verify**.
3. **Answer Packs** → choose a pack → **Add answers** (simulated top-up). Pick **Claude Opus**
   (10 answers) and ask: one Fiber payment of 10× the answer price.
4. **Proof & Receipts** → **Verify all**: your browser checks every receipt, including the
   reseller's 10% commission payments.
5. `https://51-21-195-212.sslip.io/status`: three live nodes, channels, settle times, **Books: Balanced**.
6. **Activity → Request refund**: unused bought answers return as a Fiber payment.

Code: `<REPO_URL>`. To run it yourself: `README.md` → Run.

### What works now and what comes next
**Works now (real, CKB testnet):** top-model answers paid per answer over Fiber; a price per
model as one payment; a 10% reseller commission per answer; refunds; no double charge across a
crash; books reconciled against the nodes; receipts checked in the browser and offline;
starter answers; rupiah/rupee prices; reading links and PDFs in the app; asking about a page;
a live status page. 8/8 acceptance checks pass from a clean clone.
Also: a Fiber wallet in the browser (open a channel, buy, send back, close), paying from or
cashing out to your own Fiber node, and a reseller paid on its own node by keysend.

**Simulated:** the fiat top-up button only.

**Next:** price page questions on top models higher; a reseller app; a public channel with
stablecoin pricing; hosted LSP; a licensed fiat partner; mainnet.

**Since Quest 2** **[VALIDATION]:** _what the user tests changed._
