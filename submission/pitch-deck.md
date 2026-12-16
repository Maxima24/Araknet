# Pitch deck: Araknet (14 slides)

**Fill in before submitting:** **[TEAM]** (slide 14).

The designed version is `submission/pitch-deck.pdf`, built from `submission/deck/deck.html`
with headless Chrome. To rebuild it, see `submission/deck/README.md`. Its fill-ins are three
constants at the bottom of `deck.html`. Sources for every number
are in `knowledge/business-case.md` and `evidence/`.

---

## 1. Araknet: Top AI, by the answer.
Top-model AI answers, one at a time, bought in rupiah like pulsa. Each answer is settled over
Fiber, and the shop that sold it earns 10%.
`https://51-21-195-212.sslip.io` · Show Me the Use Case: Fiber Network Product Hackathon, Dec 2026

## 2. The problem
- Everyday AI is free now. ChatGPT made text chat unlimited for free users in Aug 2026.
- The best models are not. ChatGPT Plus costs Rp349,000 a month in Indonesia: **7.8×** a
  Telkomsel customer's monthly spend (Rp44,900).
- Most people need a top model only sometimes: 7% of free and 24% of paying ChatGPT users used
  reasoning models daily.
- So 243M people in SEA-6 use AI, and only **1–2%** of the population pays for it.

## 3. Who it's for
- **Users:** students and freelancers in Indonesia (India next) who use free AI daily, buy
  prepaid airtime, and need the best answer a few times a week: a CV, a contract, homework.
- **Resellers:** the pulsa shop, BRILink agent or Toko SRC store (1.06M + 250k in Indonesia).
  They earn 10% of every answer their customers buy.
- **One answer:** a student polishes a CV with Claude Sonnet: 5 answers, Rp450. The AI seller
  is paid 0.5 CKB in one Fiber payment, and the counter earns Rp45, paid to its node at once.
- **Not for:** heavy daily users (a subscription is cheaper), or developers (APIs exist).

## 4. The product
- Open the link and 3 answers are on us. No sign-up, wallet or card.
- Pick a model: Claude Haiku is 1 answer (Rp90). Top models are 5–10 answers (GPT-6.2 Sol,
  Claude Sonnet, Gemini 4 Neon, Claude Opus, up to Rp900). The price shows before you ask.
- Packs: Rp2,250 / Rp9,000 / Rp45,000. Unused answers can be refunded.
- Read links and PDFs inside the app, and ask about the page that's open.
Screens: landing, model picker.

## 5. How Fiber is used
Three nodes on CKB testnet (fnn v0.10.1): the operator (paymaster), the AI seller, the reseller.
- Each answer: paymaster → AI seller, **price × answers in one payment**, made only once the
  answer exists, tied to `sha256(question + answer)`.
- Then paymaster → reseller: **10% as its own payment**.
- Unused answers: refunded as a Fiber payment.
- Receipts: `sha256(preimage) == payment_hash`, checked by anyone.
- **Remove Fiber and it breaks:** the AI seller and the reseller would have to trust our books
  and wait for payouts. A card can't charge Rp90.
- Crypto users can pay from, or cash out to, their own Fiber node, or a Fiber wallet that runs
  inside the web page. A reseller's own node is paid by keysend.

## 6. Proof, not promises
- **108 ms** median settle, 251 ms p95, 20/20 succeeded (`evidence/latency.md`)
- **313** real payments, every receipt verifies (`evidence/receipts.json`)
- **8/8** locked acceptance checks pass from a clean clone, including no double charge after a
  crash (`evidence/fresh-clone.md`)
- **A cooperative close paid out exactly what the books say:** 100.23 CKB to the reseller
  (`evidence/onchain.md`)
- In the app: **Verify all** in the browser; **/status** shows the nodes live and **Books:
  Balanced**
Screens: receipts verified, status.

## 7. Market
- TAM: **243M** generative-AI users in SEA-6 (Bain e-Conomy SEA 2026). ~US$6.4B a year at the
  light-user spend (upper bound).
- SAM: Indonesia's **~1.31M** counters. At 30 buyers each (assumption): ~39M buyers, ~US$1.0B a
  year.
- SOM, year 1: **1,000 counters × 30 buyers = 30,000 buyers**. That is ~US$0.79M in sales and
  ~US$0.45M gross margin.
- A light user: 3 Sonnet-class answers a day, which is **Rp40,500 a month**, one ninth of
  ChatGPT Plus.

## 8. Business model
1 answer = Rp90 (≈US$0.0049). Margin after the measured model cost and the reseller's 10%:

| Model | Price | Typical margin | Worst case, priced by length* |
|---|---:|---:|---:|
| Claude Haiku | 1 | 84% | 74% |
| GPT-6.2 Sol | 5 | 76% | 27% |
| Claude Sonnet | 5 | 56% | 27% |
| Gemini 4 Neon | 7 | 55% | 23% |
| Claude Opus | 10 | 51% | 27% |

\* Proposed: one answer per 1,000 words, so the worst case is an answer of exactly 1,000 words
(`scripts/business/scale-model.mjs`). Until this ships, a maximum-length top-model answer can
cost more than its price.

No per-answer settlement fee. A trial costs < US$0.003. The reseller's commission is the
acquisition cost, paid per answer sold. A light user (Rp40,500 a month) brings ~US$1.24 a
month in margin, and the counter earns ~US$0.22 a month per customer.

## 9. At scale: profitable at 1,000 users, and at 10 million
| Users | Revenue a month | Profit before staff | Margin | Peak Fiber payments/s |
|---:|---:|---:|---:|---:|
| 1,000 | $2,203 | $1,169 | 53% | 0.2 |
| 100,000 | $220k | $122k | 55% | 21 |
| 1,000,000 | $2.20M | $1.22M | 56% | 208 |
| 10,000,000 | $22.0M | $12.3M | 56% | 2,083 |

- **Break-even:** ~50 users on today's one server. Every answer is prepaid and carries its own
  model cost and reseller cut.
- **Infrastructure:** 2.7% of revenue at 1,000 users, under 0.3% from 100,000 up. Fiber adds no
  per-payment fee.
- **Channels** grow with shops and AI sellers, not users. A consumer never opens a channel.
- Assumptions: light top-model users (3 Sonnet-class questions a day), all packs sold at
  counters, 0.7% to collect rupiah, 20 payments a second per node pair (not yet measured).
  `node scripts/business/scale-model.mjs`

## 10. Competition
| | Araknet | Meter / Meterline | Subscriptions |
|---|---|---|---|
| User sees | Rupiah, "answers left" | CKB | A monthly bill |
| Needs | Nothing | A Fiber node / wallet | A card |
| Top models | Yes, by the answer | Meter: yes / Meterline: small models | Yes, monthly |
| Reseller paid per answer | **Yes** | No | No |
| Refunds, books vs nodes | **Yes** | Not documented | — |

Where they lead: Meter streams and has free models, and Meter, Blitz and PayLink give users
their own keys on the public network. Meterline is live 24/7 and filed with a video.

## 11. Growing the Fiber ecosystem
- **Volume:** consumers' rupiah spend becomes Fiber payments, two per answer, without anyone
  touching crypto.
- **New nodes that earn:** every reseller is a Fiber node with income in CKB, paid per answer.
  Shops join the network because it pays them.
- **Demand for CKB:** channels must be funded, so more answers means more CKB locked as working
  capital.
- **One Rp9,000 pack** (100 answers) makes up to 200 Fiber payments, and the consumer installs
  no wallet.
- **Doors in:** a Fiber wallet in the browser or your own node: pay from it, take your balance
  with you; and a reseller paid on its own node.

## 12. Where it goes: AI will be sold like airtime, and Araknet is the till
Consumer AI spend tripled to ~$40bn in 2026, sold mostly as monthly subscriptions. The next
billion users are prepaid (82% in India, ~95% at Telkomsel) and cardless (credit cards: 5.9% of
Indonesian adults, 4.6% of Indian).
- **Now:** top AI by the answer in rupiah, sold at Indonesia's counters. Live on testnet.
- **Next:** India. ₹ packs are built. ChatGPT's largest market; ~13M kirana stores.
- **Then:** any AI service by use (image, voice, translation, tutoring). Outside sellers are paid
  per use over Fiber, and Araknet takes a share.
- **Later:** a balance agents can spend, one call at a time, within limits the person sets.

The moat is a sales network paid to sell: 10% of every answer, against the 1–4% a counter makes
on airtime. Sources and the full case: `knowledge/investor-case.md`.

## 13. Roadmap
1. **Dec 18:** live link, ways into CKB, user validation, video.
2. **Q1:** a reseller app (sell packs, see earnings per answer); price long answers by length.
3. **Q2:** a public channel with stablecoin pricing; Fiber's hosted LSP so resellers run light
   nodes.
4. **Then:** a licensed fiat partner for real rupiah top-ups; mainnet; India.

## 14. The ask
- **A pilot:** one counter network or agent partner in one Indonesian city.
- **Advice:** stored-value and e-money rules for prepaid AI credit in Indonesia.
- **From the Fiber team:** a hosted LSP and stablecoin channels for resellers' light nodes.
- **Team:** [TEAM]
Try it: `https://51-21-195-212.sslip.io`
