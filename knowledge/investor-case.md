# Araknet for investors: the till for AI

Written Dec 16 2026. This is the case for putting money in. The detailed numbers behind it are
in `knowledge/business-case.md`; the scale figures come from `scripts/business/scale-model.mjs`,
which anyone can re-run with their own assumptions.

**Sources.** Market facts were gathered Dec 15–16 2026. Each carries its source, date and a tag:
**V** read in the primary document, **S** seen only in news or search excerpts. Our own
arithmetic is marked **calc**, and our assumptions are marked as such.

## 1. The bet

AI will be sold the way airtime is: prepaid, in small amounts, at the counter. Most of the next
billion AI users have no credit card and top up their phone prepaid. Today the best models reach them
only as monthly subscriptions, which cost several times their phone spend. Araknet is the till
that sells AI to them one answer at a time. Every answer is settled over Fiber, and the shop that
sold it earns a cut of every answer.

The wedge is top-model answers in rupiah through Indonesia's counters. The business is the till
itself: any AI service, sold by use, to anyone, through the shops they already use.

## 2. Why now

| Fact | Figure | Source |
|---|---|---|
| Consumer AI spending, worldwide | ~$40bn in 2026, up from ~$12bn in 2025; ~2.0bn users | Menlo Ventures, 15 Sep 2026 (V) |
| Generative-AI users in SEA-6 who pay | 243M users; 1–2% of the population pays | Bain/Google/Temasek e-Conomy SEA, 21 Oct 2026 (V) |
| India's wireless subscribers on prepaid | 82% (Sep 2026) | TRAI, 1 Dec 2026 (V) |
| Telkomsel subscribers on prepaid | 147.6M of 156.1M, "almost 95%" | Telkom Annual Report FY2025 (V) |
| Adults with a credit card | Indonesia 5.9%, India 4.6% (2024) | World Bank Global Findex 2025 (V) |
| ChatGPT Plus in Indonesia | Rp349,000 a month: 7.8× Telkomsel's monthly ARPU | Jagat Review, 30 Nov 2026 (V); business case §2 |
| A card payment in Indonesia | 2.9% + Rp2,000: the fixed part alone is **22 answers** | Midtrans pricing, Dec 2026 (V); calc |
| A QRIS top-up of up to Rp100,000 | 0% merchant fee since 1 Oct 2026; 71.9M QRIS users | Bank Indonesia, 17 Aug 2026 (V); CNBC Indonesia, 18 Nov 2026 (V) |
| Pay-per-use already won small goods | 75% of India's salty-snack sales are ₹5 packs | Nielsen via HDFC Securities, 20 Jul 2026 (V) |
| Machine payments are answer-sized | 87% of x402 agent payments are $0.0001–$0.10 | Chainalysis via Brave New Coin, 15 Oct 2026 (V) |

Read together: AI spending is tripling, and it is sold mostly as monthly subscriptions (our reading). The
people who will add the next billion users are prepaid and mostly cardless, and they buy
everything else in small units. A card can't carry a Rp90 sale, and Bank Indonesia's merchant fee
on a QRIS payment this small is now 0%. What was missing was a way to settle each answer with the AI seller
and the shop. Fiber is that way.

## 3. It makes money at 1,000 users and at 10 million

Every answer is paid for in advance. It carries its own model cost and its own reseller cut, and
it settles over Fiber with no per-payment fee. So the margin doesn't depend on size. With light
top-model users (3 Sonnet-class questions a day, Rp40,500 a month), every pack sold through a
counter, 0.7% to collect the rupiah (a gateway's QRIS rate), and generous infrastructure:

| Users | Revenue a month | Profit before staff | Margin | Peak Fiber payments a second |
|---:|---:|---:|---:|---:|
| 1,000 | $2,203 | $1,169 | 53% | 0.2 |
| 100,000 | $220k | $122k | 55% | 21 |
| 1,000,000 | $2.20M | $1.22M | 56% | 208 |
| 10,000,000 | $22.03M | $12.28M | 56% | 2,083 |

- **Break-even is about 50 light users** on today's single server (~$60 a month).
- **Infrastructure is a small, shrinking share of revenue:** 2.7% at 1,000 users, about 0.3% at
  100,000 and 1 million, 0.07% at 10 million.
- **The money comes in first.** Packs are prepaid, so each answer is paid for before its model
  cost is incurred.
- **Acquisition costs nothing up front.** The counter earns 10% of each answer it sold, when the
  answer is sold.
- **Falling model prices widen the margin.** Our price is in rupiah per answer, and the price per
  token for a given quality keeps falling.

The two numbers that decide the size are ours, not measured: buyers per counter (30 assumed) and
answers per buyer. The pilot in §8 measures both.

## 4. Why the money doesn't run into the mud

| Where AI products lose money | What Araknet does |
|---|---|
| Free users who never pay | 3 starter answers per person, capped at 20 per address and 500 a day in total. A typical trial costs under $0.003 in model fees (measured) |
| Heavy users on a flat fee | There is no flat fee. Ten times the use is ten times the revenue |
| Very long answers | **Proposed:** price by length, one answer per 1,000 words. The worst case then keeps 23–27% on every top model. Until this ships, a maximum-length top-model answer can lose money (business case §4) |
| Model prices change | Prices are set per model, in answers. A model can be repriced without touching the payments |
| Paying for distribution up front | The reseller is paid per answer sold, never in advance |
| Chargebacks and payment fees | Payments are prepaid and final, inside channels with no per-payment fee |
| The price of CKB moves | On mainnet, prices are pegged to the rupiah or paid in a stablecoin such as RUSD, which Fiber supports (roadmap) |

**Nothing is locked; everything is metered.** The demo gives everything at once, and so will the
product. No feature sits behind a tier. Reading a page or a PDF in the side panel is free,
because it costs us only bandwidth and brings people back. Anything that calls a model costs
answers, priced from what that model costs us (and, once length pricing ships, from how long
the answer is).

## 5. Why it scales further than other Fiber apps

- **Channels grow with sellers and shops, not with users.** A consumer never opens a channel.
  Araknet needs one channel per AI seller and one per counter. A design where each user holds a
  Fiber node or wallet needs an on-chain channel open, and locked CKB, for every user. (Our own
  browser wallet, for crypto users who want it, reserves about 100 CKB per channel.)
- **The load is spread out.** 10 million light users make about 2,100 Fiber payments a second at
  peak. Channels are independent, so the payments can be spread over more node pairs. *Not
  measured yet:* how many payments a second one node pair settles. The model assumes 20; a
  concurrent burst between our own nodes would measure it.
- **The shops bring the users.** Each new counter brings its customers, and is paid only for
  what they buy.

## 6. Where it goes

1. **Now: top AI by the answer** in Indonesia, sold at counters in rupiah (built and live on
   testnet).
2. **Next: India.** ₹ packs are already built. India is ChatGPT's largest market by weekly users
   (Inc42, 3 Nov 2026, V), and has about 1.36M banking agents and about 13M kirana stores (both S).
3. **Then: the till for any AI service.** Image, voice, translation, tutoring and document review,
   sold by use from the same balance and at the same counter. Outside AI sellers run their own
   Fiber node and are paid per use, as our AI seller is today. Araknet takes a share of each
   sale, as an app store does.
4. **Later: a balance that agents can spend.** A person's prepaid balance lets their AI agent pay
   for tools and data one call at a time, within limits they set. The industry is building for
   this: the x402 Foundation launched under the Linux Foundation on 14 Jul 2026, with Visa,
   Mastercard, Google, Stripe and AWS among its 40 members (V). India's NPCI is reported to be
   preparing rules for small UPI payments by AI agents (Reuters, 1 Sep 2026, V; not launched).
   84% of Indonesia's AI users say they would let an agent complete a purchase (e-Conomy SEA, V).

Each step uses the same three parts: a prepaid balance in local money, a counter that earns per
sale, and a Fiber payment per use with a receipt anyone can check.

## 7. What is defensible

- **A sales network that is paid to sell.** Airtime retail runs on margins of about 1–4% (Jio,
  Airtel and Vi distributor figures, S). Araknet pays the counter 10% of every answer, straight
  to its own node, with no statement to wait for. The network is the moat, not the code.
- **Trust anyone can check.** Every answer has a receipt anyone can check, and the books are
  matched against what the nodes report (`/status`, `evidence/`).
- **No lock-in to one AI lab.** Araknet sells the best answer from any lab, and reprices as labs
  compete. A subscription from one lab can't do that.
- **Prices set from measured costs.** We measure each model's cost per answer and set its price
  from that (business case §4).

## 8. What the first money proves

**A pilot:** about 100 counters in one Indonesian city for 3 months, on mainnet, with a licensed
partner to collect the rupiah.

| What we measure | Assumed today | Good enough to grow |
|---|---|---|
| Buyers per counter | 30 | 10 or more |
| Answers bought per buyer a month | 450 (light top-model user) | 100 or more |
| Margin per answer, all models | 50–76% typical | 50% or more, with length pricing |
| Counters still selling after 3 months | — | over half |

If these hold, the next round pays for more cities, then India. If buyers per counter stay under
5, the counter isn't the channel, and we learn that for the cost of one city.

**Risks** are set out plainly in `knowledge/business-case.md` §8. The largest: willingness to pay
is unproven, telcos give premium AI away in bundles, and prepaid AI credit in Indonesia needs a
legal opinion on stored-value rules.
