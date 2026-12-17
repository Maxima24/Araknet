<h1 align="center">
  <a href="https://51-21-195-212.sslip.io"><img src="docs/readme/hero.png" width="100%" alt="Araknet. Buy AI like airtime. Top models, one answer at a time. Each answer is paid over a Fiber channel on CKB testnet."></a>
</h1>

<p align="center">
  <a href="https://51-21-195-212.sslip.io"><b>Try the app</b></a>
  &nbsp;·&nbsp;
  <a href="https://drive.google.com/file/d/1yf7csThOHcC2Tx1kpFwDD1aLT8X8YEgE/view" title="Play the 3-minute demo on Google Drive">Watch the 3-minute demo</a>
  &nbsp;·&nbsp;
  <a href="https://51-21-195-212.sslip.io/status">See the network live</a>
  &nbsp;·&nbsp;
  <a href="#run-it-yourself">Run it yourself</a>
</p>

**ChatGPT Plus costs [Rp349,000 a month](knowledge/business-case.md) in Indonesia. On Araknet, [Rp9,000 buys 100 answers](knowledge/business-case.md) from Claude, GPT, Gemini or DeepSeek, and they never expire.**

Indonesians already buy phone credit, *pulsa*, a little at a time at the counter down the street. Araknet puts top AI on that counter. The shop that sold the pack earns 10% of every answer, paid to its own Fiber node as each answer is delivered.

<a href="https://drive.google.com/file/d/1yf7csThOHcC2Tx1kpFwDD1aLT8X8YEgE/view" title="Play on Google Drive · 3:00 · captions in the picture"><img src="docs/readme/video.png" width="100%" title="Play on Google Drive · 3:00" alt="Play the 3-minute Araknet demo on Google Drive. Chapters: 0:00 start, 0:16 packs, 0:29 top-up, 0:38 models, 0:50 ask, 1:05 document, 1:13 payments, 1:29 verify, 1:42 tutorial, 2:04 nodes, 2:20 refund, 2:34 wallet, 2:48 close."></a>

<p align="center"><sub>
  Plays on Google Drive, captions in the picture.
  Offline: <a href="docs/demo/Araknet-3-Minute-Demo.mp4">the MP4 in this repo</a>
  · <a href="docs/demo/Araknet-3-Minute-Demo.en.srt">English subtitles (.srt)</a>
  · <a href="docs/DEMO.md">chapter guide</a>
</sub></p>

<p align="center">
  <a href="evidence/latency.md"><img src="docs/readme/stat-latency.png" width="32%" alt="Measured: 108 ms median Fiber payment across 20 testnet runs. Evidence: evidence/latency.md"></a>
  <a href="evidence/receipts.json"><img src="docs/readme/stat-receipts.png" width="32%" alt="Measured: 313 receipt hashes verified offline against the exported receipts. Evidence: evidence/receipts.json"></a>
  <a href="evidence/outside-node.md"><img src="docs/readme/stat-node.png" width="32%" alt="Measured: 10% commission, earned by a second machine on its own Fiber node. Evidence: evidence/outside-node.md"></a>
</p>

Live on CKB testnet with real model replies and real Fiber payments. Only the rupiah checkout is simulated.

## Inside the app

One balance, any model. Today she rewrites her CV with Claude Sonnet for 5 answers. Tomorrow she practises an interview question with Claude Haiku for 1. When the offer arrives, she opens the PDF beside the chat and asks about a clause.

Every screen below is the live site, captured on 18 December 2026.

<p align="center">
  <img src="docs/readme/tour-01.png" width="49%" alt="01 Every top model, priced in answers. The model picker: Deepseek and Claude Haiku cost 1 answer (about Rp90); Deepseek Think 3, GPT-6.2 Sol 5, Claude Sonnet 5. The cost shows before she sends.">
  <img src="docs/readme/tour-02.png" width="49%" alt="02 A document, not a wall of text. The 57-word Junior Accountant CV Summary open beside the chat, with Copy, Download .md and Print / Save as PDF.">
</p>
<p align="center">
  <img src="docs/readme/tour-03.png" width="49%" alt="03 Tutorials open beside the chat. A one-answer Claude Haiku search lists YouTube videos on writing a CV summary in the side panel.">
  <img src="docs/readme/tour-04.png" width="49%" alt="04 Each answer shows what it cost. Answer Details: answer settled, paid in 222 ms; model Claude Sonnet; used 5 answers; balance 98 answers left; check this receipt.">
</p>
<p align="center">
  <img src="docs/readme/tour-05.png" width="49%" alt="05 Every payment checks out in the browser. Proof and receipts: answer and commission rows, all settled, 4 of 4 receipts verified in the browser.">
  <img src="docs/readme/tour-06.png" width="49%" alt="06 The network, in the open. The status page: paymaster, service and reseller nodes online; books balanced; last payment 108 ms; median of the last 50 payments 111 ms; 184 answers settled.">
</p>
<p align="center">
  <img src="docs/readme/tour-07.png" width="49%" alt="07 A balance in plain words. Activity: 101 answers left, add answers, request refund, and a list of answers received and the pack added.">
  <img src="docs/readme/tour-08.png" width="49%" alt="08 Packs, like data bundles. 25 answers for Rp2.250, 100 for Rp9.000, 500 for Rp45.000, each paid once with no renewal.">
</p>

<img src="docs/readme/phones.png" width="100%" alt="Made for the phone in her pocket. Three phone screens at 390 px wide: the landing page, the CV chat with its document card, and the answer packs.">

> **Try it in a minute.** [Open Araknet](https://51-21-195-212.sslip.io) and you start with three free answers. Pick Claude Haiku and ask *“Give me one interview question for a junior accountant.”* Your balance goes from 3 to 2. Open **Proof & Receipts**, press **Verify all**, and your browser checks the payment itself. No wallet needed.

## Why it runs on Fiber

A 10% cut of a Rp90 answer is Rp9. That is too small to send on its own by card or bank transfer, so a shop would normally wait for a monthly statement and trust whoever sends it. On Fiber the shop is paid with every answer, on its own node, and can check its balance whenever it likes.

At [1:13 in the demo](docs/DEMO.md), one CV rewrite produces two payments: **0.5 CKB** to the AI service and **0.05 CKB** to the reseller. Both move over open channels. The chain only records the [channels opening and closing](evidence/onchain.md), so each answer settles without an on-chain transaction of its own.

<img src="docs/readme/flow.png" width="100%" alt="Who got paid? The paymaster pays the service node, the AI provider, +0.5 CKB (50,000,000 shannons) for the answer, and the reseller node, the shop, +0.05 CKB (5,000,000 shannons), 10%. A shop that sells Araknet runs its own Fiber node and earns 10% of every answer.">

## How it works

A Next.js chat sits in front of a Node.js billing service, a SQLite ledger and three Fiber nodes. The ledger knows what she can spend. The nodes know what everyone was paid. Araknet checks one against the other.

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontFamily": "Georgia, Times New Roman, serif", "primaryColor": "#160f12", "primaryTextColor": "#f3eae3", "primaryBorderColor": "#c51f39", "secondaryColor": "#160f12", "tertiaryColor": "#160f12", "lineColor": "#e5485f", "textColor": "#ab9da1", "edgeLabelBackground": "#0c080a"}}}%%
flowchart TD
    UI["Next.js chat"] -->|Question and model| API["Node.js billing service"]
    API <-->|Generate and hold reply| AI["Model provider"]
    API <-->|Balance and payment state| DB[("SQLite ledger")]
    API -->|Settle over Fiber| P["Paymaster"]
    P -->|Answer payment| S["Service node"]
    P -->|10% commission| R["Reseller node"]
    S -->|Refund unused paid credit| P
    API -->|Reply and receipt| UI
```

1. **Before the model runs**, [billing](backend/src/billing.js) checks her balance. A retried request returns the saved reply instead of charging twice.
2. **Before she sees the reply**, Araknet holds it until the Fiber payment settles. Only then does the [ledger](backend/src/ledger.js) debit her balance. The commission is a separate payment with its own record.
3. **After settlement**, her browser can check any receipt against its payment hash, and the backend compares its books with the balances the nodes report. If the server restarts mid-payment, it recovers the payment by its hash.

[Technical specification](docs/SPEC.md) · [Fiber integration](backend/src/fiber.js) · [Independent node test](evidence/outside-node.md)

## The numbers

<img src="docs/readme/margin.png" width="100%" alt="One rewrite, itemised. A five-answer Claude Sonnet rewrite at Rp90 an answer: prepaid value Rp450; model call, typical, minus Rp151; shop, 10%, minus Rp45; collection minus Rp3; left before infrastructure about Rp251. Source: knowledge/business-case.md.">

A Claude Sonnet rewrite brings in **Rp450**. In our [cost study](knowledge/business-case.md) a typical Sonnet call cost about **Rp151**. The shop takes **Rp45** and collecting the rupiah costs about **Rp3**, which leaves about **Rp251** before infrastructure and staff.

The counter does well too. Every full Rp9,000 pack it sells pays it Rp900 as the answers are used. Ten such buyers bring it Rp9,000 a month from customers it already serves. Whether that is worth a shopkeeper's time is exactly what the pilot will test.

### At one million users

Monthly scenarios in USD, using costs from a 36-response study, a 10% reseller commission, a 0.7% collection fee and Rp18,387 to the dollar. These are projections, not sales.

| Paying customers | Requests per buyer per month | Revenue | Contribution | Margin |
| ---: | --- | ---: | ---: | ---: |
| 100,000 | 20 Haiku + 10 Sonnet | $34,263 | $21,177 | 61.8% |
| 1,000,000 | 20 Haiku + 10 Sonnet | $342,633 | $212,612 | 62.1% |
| 1,000,000 | 90 Sonnet | $2,202,643 | $1,222,940 | 55.5% |

If one million people use Araknet and 10% of them pay, **the first row applies**. If one million paying buyers each make three Sonnet requests a day, the model leaves **$1.22 of contribution per buyer per month**.

Contribution is what remains after model calls, commissions, collection fees and estimated infrastructure. Payroll, acquisition, support, free usage and taxes still come out of it.

Long answers are the risk. Double the Sonnet cost in the last row and the margin falls to **22.0%**, and very long answers can already lose money. [Reproduce the calculations and stress tests](docs/ECONOMICS.md).

## What the money would do

A [90-day pilot](knowledge/investor-case.md): 100 airtime counters in one Indonesian city, with a licensed payment partner. We would track how many buyers come back for a **second pack**, how often they spend paid answers and what each shop earns.

We move to a second city only if the pilot hits both targets:

- 10 or more buyers per counter, each buying at least 100 answers a month.
- A contribution margin of at least 50%, with more than half the counters still selling after 90 days.

Before going further we would load-test long responses and channel liquidity. The high-usage scenario needs **208 payments per second at peak**. The benchmark below measures latency, not throughput.

## Claims

- **108 ms median settlement**, 251 ms p95 and zero failures across [20 direct testnet payments](evidence/latency.md). This measures payment time only. [Model response times](evidence/timings.md) are separate.
- **313 receipt hashes verified offline** against the [exported receipts](evidence/receipts.json). The export includes test payments. It does not measure customer adoption.
- **A second machine earned commission** and received a refund through [its own Fiber node](evidence/outside-node.md). A [browser wallet](evidence/browser-wallet.md) also opened and closed a channel.

## Run it yourself

With Node.js 24 you can check the receipts and the economics without a wallet or an API key. The [full integration suite](docs/RUN.md) also needs funded testnet nodes.

```bash
node scripts/verify.mjs evidence/receipts.json
node scripts/business/scale-model.mjs
```

For the unit tests and offline checks from a fresh checkout, install the dependencies first.

```bash
npm install
npm run check:fast
```

To run the whole thing on your own machine, the [setup guide](docs/RUN.md) funds three isolated Fiber nodes and opens their channels.

<br>

<p align="center">
  <img src="frontend/public/favicon.svg" width="40" alt="Araknet spider mark"><br>
  <sub><b>Araknet</b> · Top AI, by the answer.</sub><br>
  <sub><a href="docs/RUN.md">Local setup and tests</a> · <a href="docs/DEPLOY.md">Deployment</a> · <a href="docs/BUILD_LOG.md">Build history</a> · <a href="docs/BUILT_DURING_EVENT.md">Work completed during the event</a></sub>
</p>
