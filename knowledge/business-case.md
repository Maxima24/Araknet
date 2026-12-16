# Araknet business case: top AI, by the answer

Rewritten Dec 14 2026 (strategist) for the position the human adopted in Amendment 3 of
`harness/BRIEF.md`. It replaces the Dec 10 case, which priced a budget model at $0.002–0.003 an
answer. That case no longer holds: everyday AI became free and unlimited in Aug 2026.

**Sources.** Market figures come from `research_notes/Fiber field and market Dec 13/market.md`,
where each has its URL, date and a reliability tag: OFFICIAL, PRESS, DERIVED or UNVERIFIED.
Field facts come from `.../field-scan.md`. Product facts come from `evidence/` and the code.
The model costs come from our own measurement on Dec 14 (§4). FX is Rp18,387 per US$ (JISDOR,
10 Dec 2026).

## 1. The case in four sentences

Everyday AI is now free, but top models (Claude Opus, GPT-6.2 Sol, Gemini 4 Neon) still sit
behind subscriptions that cost 1.7–9× a phone's monthly airtime spend in Indonesia and India.
Most people need a top model only sometimes, so they pay nothing and do without. Araknet sells
those answers one at a time in rupiah, through the counters that already sell pulsa, and the
counter earns on every answer. Fiber makes it work: each answer is its own payment to the AI
seller, with a 10% cut paid to the reseller as a separate Fiber payment, and each has a receipt
anyone can check.

**The sentence a judge repeats:** "Meter and Meterline sell AI by the CKB to people who run a
Fiber node. Araknet sells top-model answers by the rupiah to people who never will, through the
airtime resellers who already serve them, each paid per answer over Fiber."

## 2. The problem, in numbers

| Fact | Figure | Tag |
|---|---|---|
| Generative-AI users in SEA-6 (Indonesia, Vietnam, Thailand, Philippines, Malaysia, Singapore) | 243M, or 58% of the working population | OFFICIAL (Bain e-Conomy SEA 2026, 21 Oct 2026) |
| Share of the SEA-6 population paying for generative AI | 1–2% (US households: 3%) | OFFICIAL (same report) |
| Everyday AI | unlimited free text chat, plus a free "Think" button, since Aug 2026 | OFFICIAL (OpenAI) |
| ChatGPT Plus / Go in Indonesia | Rp349,000 / Rp75,000 a month, monthly billing only | PRESS (Kompas, Jul 2026) |
| Telkomsel monthly ARPU | Rp44,900 (Q3 2026, 151.1M subscribers) | PRESS |
| Plus vs that ARPU | 7.8× (Go: 1.7×) | DERIVED |
| ChatGPT Go in India vs Jio ARPU (₹218.8) | ₹399 = 1.8× (Plus ₹1,999 = 9.1×) | DERIVED |
| How often people need heavy AI | after GPT-5, 7% of free users and 24% of Plus users used reasoning models daily | PRESS (Altman, Aug 2025) |
| Daily use in SEA | about a fifth of generative-AI users use it daily | OFFICIAL (Bain 2026) |

The gap: the price of a top model comes in one monthly size, and that size is several times
what people spend on their phone. Telcos have noticed the demand. Telkomsel sold ChatGPT Go
vouchers inside data packs (from Rp50,000), and IM3 and Tri bundle 6 months of Gemini AI Plus
(Rp150,000 and Rp100,000) (PRESS/OFFICIAL). But these are still subscriptions, or giveaways
that end. Nobody sells **one top-model answer** through the pulsa channel.

## 3. The product, and who pays whom

- **Consumer:** buys an answer pack in rupiah (Rp2,250 / Rp9,000 / Rp45,000 for 25 / 100 / 500
  answers at Rp90 per answer; rupee prices too) and sees "answers left". A quick model answer
  costs 1 answer. A top-model answer costs 5–10 answers (Rp450–900). The price is shown before
  asking, and the user never sees a wallet, a token or a fee.
- **AI seller (service node):** paid over Fiber for each answer, once the answer exists.
- **Reseller (the counter):** earns 10% of every answer its customers buy, paid automatically
  as its own Fiber payment. This is the distribution engine (§6).
- **Operator (Araknet):** holds the prepaid float, as an airtime operator does. Unused bought
  answers are refunded as a real Fiber payment, so the money is never trapped.
- **Ways into CKB (Amendment 3, being built for submission):** a crypto user can pay a Fiber
  invoice from their own wallet, or cash out unused bought answers to their own wallet, and an
  outside reseller runs their own node and earns per answer by keysend. The consumer still
  never needs crypto. These are doors into the ecosystem, not a requirement.

## 4. Unit economics per model (measured)

**Method.** On Dec 14 we asked six everyday questions (an email to a landlord, compound
interest in rupiah, a slow laptop, studying abroad, a 3-day Yogyakarta trip, a junior
accountant's CV). Each went to each model through Araknet's own `backend/src/llm.js` via
OpenRouter, with the production cap of 1,536 output tokens. That is 36 answers. Costs use
OpenRouter's list prices per million tokens on Dec 14: Haiku $0.10/$0.50, Sonnet and Sol $2/$10,
Neon $3/$15, Opus $4/$20 (input/output). Revenue: 1 answer = Rp90 ≈ US$0.0049. The reseller
gets 10% of the price.

| Model | Price (answers) | Price (Rp) | Revenue | Reseller 10% | Median cost | Margin, typical | Cost at 1,536 tokens | Margin at 1,536 tokens |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Claude Haiku 5.5 (default) | 1 | 90 | $0.0049 | $0.0005 | $0.0003 | **84%** | $0.0009 | 72% |
| GPT-6.2 Sol | 5 | 450 | $0.0245 | $0.0024 | $0.0035 | **76%** | $0.0178 | 17% |
| Claude Sonnet 5.5 | 5 | 450 | $0.0245 | $0.0024 | $0.0082 | **56%** | $0.0178 | 17% |
| Gemini 4 Neon | 7 | 630 | $0.0343 | $0.0034 | $0.0119 | **55%** | $0.0266 | 12% |
| Claude Opus 5.5 | 10 | 900 | $0.0489 | $0.0049 | $0.0190 | **51%** | $0.0355 | 17% |

Not measured in this run: DeepSeek (1 answer) and DeepSeek Think (3 answers). Margin = revenue −
reseller cut − model cost, as a share of revenue. Settlement costs nothing per payment: payments
inside an open channel have no on-chain fee (`evidence/onchain.md`).

What the table says:
- **Every top model clears ~50% on a typical answer and stays positive at 1,536 tokens** (the cap
  when this was measured; about 1,100 words). The
  prices were set from this measurement (Amendment 3).
- **"Ask about this page" at the cap can lose money on top models.** A full page adds up to
  12,000 characters, about 3k input tokens (estimate). At the 1,536-token output cap that turns
  Sol, Sonnet and Opus to about −7% and Neon to about −14%. A typical page question stays
  positive: Sonnet comes to about $0.014 against $0.022 net. Fix before launch: add 1–2 answers
  to page questions on top models, or cap page text lower.
- **Starter answers cost almost nothing.** Three Claude Haiku answers cost at most $0.0027 in
  model fees at the cap. That is the whole acquisition cost of a trial user.

**Since Dec 15 the token cap is 8,192, not 1,536.** Detailed answers were stopping
mid-sentence at 1,536 tokens and being shown as complete. At 8,192 tokens a long top-model answer
costs more than its price: Opus is $0.165 against $0.049, Sol and Sonnet $0.082 against $0.0245
(OpenRouter list prices, Dec 15). The fix is to **price long answers by length**. One answer
would cover up to about 1,000 words, and a longer reply would cost the model's price again for
each further 1,000 words. The worst case is then an answer of exactly 1,000 words, and it still
keeps 23% (Gemini 4 Neon) to 27% (Sol, Sonnet, Opus) after the reseller's 10%, assuming a generous
1,000 input tokens; at the 8,192-token ceiling it keeps 38-41% (`scripts/business/scale-model.mjs`,
second table). Most answers stay under 1,000 words, so most prices don't change. This needs a
brief amendment; until then, a very long top-model answer can lose money (-253% at the ceiling
for Opus).

**A light top-model user.** 3 Sonnet-class answers a day is 450 answers a month: **Rp40,500
(~$2.20)**. That is one ninth of ChatGPT Plus (Rp349,000) and 0.9× Telkomsel's monthly ARPU.
Araknet's margin at the typical rate is ~$1.24 a month. The reseller earns ~$0.22 a month per
customer, and more customers per counter multiply it.

## 5. Market size (TAM, SAM, SOM)

Every assumption below is ours and is labelled; validation (§8) tests the two that matter.

- **TAM: 243M people.** SEA-6 generative-AI users (OFFICIAL). If every one spent like the light
  top-model user above, that would be ~US$6.4B a year. This is an upper bound, not a forecast.
- **SAM (Indonesia first): ~1.31M counters that already sell pulsa and payments.** That is
  1.06M BRILink agents in 60k+ villages (Sep 2026, PRESS) plus 250,000+ Toko SRC stores (PRESS).
  *Assumption:* 30 occasional top-model buyers per counter gives ~39M buyers and ~US$1.0B a
  year at the light-user spend.
- **SOM (year 1): 1,000 counters**, under 0.1% of that channel (assumption). With 30 buyers each
  that is 30,000 buyers, **~US$0.79M a year in answer sales and ~US$0.45M gross margin** after
  model costs and the 10% reseller cut (56% typical margin, Sonnet-class mix).
- **India next:** Spice Money's ~1.7M agents (PRESS/OFFICIAL), Jio's 503.6M and Airtel's 486.8M
  wireless subscribers (TRAI, Jun 2026, PRESS). The same ₹ packs are already in the app.

## 5b. Scale: the margin is the same at 1,000 users and at 10 million

Every answer is paid for before its model cost is incurred, carries its own model cost and its
own reseller cut, and settles at no per-payment fee. So profit grows with answers sold, and
the margin doesn't depend on size. From `scripts/business/scale-model.mjs` (light top-model users
as in §4, every pack sold through a counter, 0.7% to collect rupiah, generous infrastructure):

| Users | Answers sold a month | Revenue a month | Model cost | Resellers' 10% | Top-up fees | Infrastructure | Profit before staff | Margin | Peak payments/s |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1,000 | 450,000 | $2,203 | $738 | $220 | $15.42 | $60.00 | **$1,169** | 53% | 0.2 |
| 100,000 | 45,000,000 | $220k | $74k | $22k | $1,542 | $680 | **$122k** | 55% | 21 |
| 1,000,000 | 450,000,000 | $2.20M | $738k | $220k | $15k | $6,020 | **$1.22M** | 56% | 208 |
| 10,000,000 | 4,500,000,000 | $22.03M | $7.38M | $2.20M | $154k | $14k | **$12.28M** | 56% | 2083 |

- **Break-even is about 50 light users** on today's single server (~US$60 a month). Each light
  user leaves ~US$1.23 a month after model cost, the reseller's 10% and collection fees.
- **Infrastructure is a small, shrinking share:** 2.7% of revenue at 1,000 users, about 0.3% at
  100,000 and 1 million, and 0.07% at 10 million users and ~2,100 Fiber
  payments a second at peak (two per answer). It is shared by every user; model cost and
  commission are paid per answer, out of that answer's price.
- **Growth is customer-funded.** Packs are prepaid, so cash comes in before the model is
  paid. The counter is paid per answer sold, so acquisition costs nothing up front.
- **Falling model prices widen the margin.** Prices are in rupiah per answer; model prices per
  token keep falling for a given level of quality.
- **Not measured yet:** how many payments a second one pair of Fiber nodes settles. The model
  assumes 20 and adds node pairs as volume grows, because channels are independent. A
  concurrent payment burst between our own nodes would measure it.
- **Not included:** staff, marketing beyond the commission, and a fiat partner's fees above
  0.7%.

## 6. Go-to-market: the reseller is the channel and the CAC

1. **The counter sells packs like pulsa** and earns 10% of every answer its customers use, paid
   to its own Fiber node the moment the answer settles. No invoices, no monthly statement, and
   no trust in our books: the reseller's node holds the payments.
2. **Starter answers** (3, operator-paid, rate-limited) let a customer try before the counter
   sells them a pack.
3. **Launch market:** students and freelancers in Indonesia who already buy pulsa and use free
   AI daily. Next: India (₹ packs are built).
4. **CAC ≈ the commission.** We pay for distribution per answer sold, not up front. The trial
   costs < $0.003 in model fees (§4).

## 7. Why Fiber, and why now (the remove-the-sponsor test)

Remove Fiber and Araknet becomes a database with a balance column. It then loses the three
things the business depends on:
1. **Per-answer payment to independent parties.** The AI seller and the reseller are paid for
   each answer as it happens, with no monthly settlement and no trust in the operator's books.
   A database can only promise to pay them later.
2. **Receipts anyone can check.** `sha256(preimage) == payment_hash`, checked offline
   (`scripts/verify.mjs`, 313 receipts in `evidence/receipts.json`) and in the browser.
3. **Books proven against an outside source.** The ledger must equal the channel movements the
   nodes report (`GET /api/reconcile`, the /status page, `evidence/onchain.md`).

Cards can't do any of this at Rp90: the fixed fee alone is many times the price. Fiber settles
a payment in a median of 108 ms (`evidence/latency.md`) at no per-payment chain fee.

## 8. Risks, stated plainly

| Risk | What we know | What we do |
|---|---|---|
| Willingness to pay is tiny | 1–2% of SEA-6 pays for gen AI (OFFICIAL). ChatGPT earns ~$0.22 per Indian weekly user per year in-app, and Perplexity ~$0.01 per Indian monthly user per month after the Airtel year (DERIVED) | We sell occasional top-model answers, not a habit. Validation on Dec 15–16 tests "one top-model answer for Rp450–900?" with real people |
| Telcos give premium AI away | Gemini AI Plus in IM3/Tri packs, Telkomsel Go vouchers, Jio and Airtel free years (PRESS/OFFICIAL) | Giveaways end, and their conversion is weak (Perplexity India MAU fell from ~22M to ~14M). A per-answer purchase is the step after the free year |
| Incumbents copy pay-as-you-go | OpenAI is testing credits for Free and Go users (OFFICIAL), but for Codex/Work, not chat. Poe and OpenRouter sell credits | Our moat is the counter network that earns per answer, not the price |
| Direct rivals on Fiber | Meter (live, streaming, 13 models, user-owned nodes) and Meterline (live, filed, same pitch) | They show CKB and need a node. We show rupiah and need nothing. Comparison in `README.md` |
| Crypto as payment | Crypto is not a legal means of payment in Indonesia (BI/OJK, PRESS). India: 30% tax and 1% TDS on VDA transfers (PRESS) | The consumer pays rupiah for prepaid service credit, and Fiber stays on the operator side. "Designed to fit", not "compliant": stored-value rules need a legal opinion (UNVERIFIED) |
| The channel is thinning | BRILink fell from ~1.2M to 1.06M agents. Indonesian mobile connections fell by 38M in 2 years (PRESS) | Counters remain the place people top up. Toko SRC and digital agents (Pojok Bayar) are the growth route |
| Model prices move | Gemini 3.8 Flash doubles on 1 Jan 2027 (OFFICIAL), while frontier prices fall | Prices are in answers and set by the operator per model, so they can be repriced without changing the payment rail |
| Long answers lose money | Since the ceiling rose to 8,192 tokens (Dec 15), a top-model answer that long costs ~3.5× its price; page questions at length also lose (§4) | Price by length: one answer per 1,000 words, worst case 23–27% kept (§4). Needs a brief amendment |
| Testnet only | No mainnet, and the fiat top-up is simulated (`README.md`) | Mainnet and a licensed fiat partner are on the roadmap |

## 9. Roadmap

1. **Submission (Dec 18):** public link, the three ways into CKB (own-wallet pay and cash-out,
   an outside reseller), validation results, video.
2. **Next:** a reseller app (sell packs, see earnings per answer); a public channel to a hub
   with stablecoin pricing (Fiber supports UDTs such as RUSD) so prices don't move with CKB;
   Fiber's hosted LSP (v0.11) so resellers run light nodes on a phone.
3. **Then:** a licensed fiat partner for real rupiah top-ups at the counter, and mainnet.
