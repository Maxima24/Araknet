# Araknet | Buy AI like airtime

**A CV rewrite and a tutorial search use Rp540 of prepaid AI.** An Indonesian job applicant buys one pack, picks a model for each task and sees the cost before she asks. The shop that sold the pack can earn 10% on every answer.

[Try the app](https://51-21-195-212.sslip.io) · [Watch the 3-minute demo](docs/demo/Araknet-3-Minute-Demo.mp4) · [English subtitles](docs/demo/Araknet-3-Minute-Demo.en.srt) · [Check the network](https://51-21-195-212.sslip.io/status)

[![Play the Araknet demo. A five-credit rewrite and a one-credit search use Rp540 worth of answers.](docs/demo/cover.svg)](docs/demo/Araknet-3-Minute-Demo.mp4)

**What works today**

[108 ms median payment time](evidence/latency.md) across 20 tests · [313 verifiable receipts](evidence/receipts.json) · [Commission paid to an independent node](evidence/outside-node.md)

The [demo](docs/DEMO.md) uses real model replies and Fiber payments on CKB testnet. Rupiah checkout is simulated.

## Why come back tomorrow?

Today she spends five credits tailoring her CV. Tomorrow she might spend one preparing for an interview. When an offer arrives, she can open the PDF beside the conversation and ask about a clause.

One balance covers all three jobs. Araknet calls these credits **answers**. At the [demo price](knowledge/business-case.md), Rp9,000 buys 100 credits. Spend them on 100 quick questions, 20 five-credit rewrites or a mix. Unused credits carry over without a monthly renewal.

> **Try it in a minute**
>
> 1. [Open Araknet](https://51-21-195-212.sslip.io) and start with three free answers.
> 2. Choose Claude Haiku. Ask *“Give me one interview question for a junior accountant.”* Watch the balance drop from 3 to 2.
> 3. Open **Proof & Receipts** and select **Verify all**. You can check the payment without a wallet.

## Why Fiber matters

A local ledger could count credits. The harder problem is paying an independent shop each time a customer uses them. With Fiber, the shop can receive its commission on its own node and check its balance without waiting for a monthly statement.

At [1:13 in the demo](docs/DEMO.md), a single CV rewrite triggers two transfers. The service node receives **0.5 CKB** and the reseller receives **0.05 CKB**. Both transfers use open Fiber channels. CKB records [channel funding and closure](evidence/onchain.md), so each question can settle without its own on-chain transaction.

## Architecture

The chat runs in Next.js. A Node.js service coordinates model calls, a SQLite ledger and three Fiber nodes. The ledger tracks what the customer can spend. The nodes track what each party received.

```mermaid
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

1. **Before generation**, [billing](backend/src/billing.js) checks the balance and looks up the message. A retry of a settled request returns the saved reply.
2. **Before delivery**, Araknet holds the generated answer, records a pending payment and waits for Fiber settlement. The [ledger](backend/src/ledger.js) debits the balance on success. Commission has its own payment record.
3. **After settlement**, the browser checks each receipt against its payment hash. Separately, the backend compares its books with balances read from the nodes. A restart recovers pending payments by hash.

[Technical specification](docs/SPEC.md) · [Fiber integration](backend/src/fiber.js) · [Independent node test](evidence/outside-node.md)

## Where the margin comes from

A five-credit rewrite uses **Rp450** of prepaid value. In the [cost study](knowledge/business-case.md), a typical Sonnet request cost about **Rp151**. Allow **Rp45** for the reseller and **Rp3** for collection. That leaves about **Rp251** before infrastructure and operating expenses.

A shop selling Indonesian mobile credit, or *pulsa*, could sell AI packs at the same counter. When a buyer uses a full Rp9,000 pack, the shop earns Rp900 in the model. Ten such buyers bring the shop Rp9,000 a month. The pilot tests whether that payout justifies the shop’s time.

### What happens at one million users?

These **monthly scenarios in USD** use costs from a 36-response study. The model assumes a 10% reseller commission, a 0.7% collection fee and Rp18,387 per dollar. These are projections, not sales figures.

| Paying customers | Requests per buyer per month | Revenue | Contribution | Margin |
| ---: | --- | ---: | ---: | ---: |
| 100,000 | 20 Haiku + 10 Sonnet | $34,263 | $21,177 | 61.8% |
| 1,000,000 | 20 Haiku + 10 Sonnet | $342,633 | $212,612 | 62.1% |
| 1,000,000 | 90 Sonnet | $2,202,643 | $1,222,940 | 55.5% |

With one million active users and 10% paying, **the first row applies**. With one million paying buyers making three Sonnet requests daily, the model leaves **$1.22 per buyer per month**.

Contribution is what remains after model calls, reseller commissions, collection fees and estimated infrastructure. Payroll, acquisition, support, free usage and taxes still come out of that amount.

Response length matters. Double the assumed Sonnet cost in the last row and the margin falls to **22.0%**. Very long answers can already lose money. [Reproduce the calculations and stress tests](docs/ECONOMICS.md).

## What we would fund first

Run a [90-day pilot](knowledge/investor-case.md) with 100 airtime counters in one Indonesian city and a licensed payment partner. Track how many buyers return to **buy a second pack**, how often they use paid answers and what each shop earns.

We would consider a second city once the pilot meets both targets.

- 10 or more buyers per counter and at least 100 credits purchased per buyer each month.
- A contribution margin of at least 50% and more than half the counters still selling after 90 days.

Before scaling further, test longer responses and channel liquidity under sustained load. The high-usage scenario requires **208 payments per second at peak**. The benchmark below measures latency, not throughput.

## Claims

- **108 ms median settlement**, 251 ms p95 and zero failures across [20 direct testnet payments](evidence/latency.md). This measures payment time only. [Model response times](evidence/timings.md) are separate.
- **313 receipt hashes verified offline** against the [exported receipts](evidence/receipts.json). The export includes test payments. It does not measure customer adoption.
- **A second machine earned commission** and received a refund through [its own Fiber node](evidence/outside-node.md). A [browser wallet](evidence/browser-wallet.md) also opened and closed a channel.

## Run and verify

With Node.js 24, run these checks without a wallet or API key. The [full integration suite](docs/RUN.md) also needs funded testnet nodes.

```bash
node scripts/verify.mjs evidence/receipts.json
node scripts/business/scale-model.mjs
```

To run the unit tests and offline checks from a fresh checkout, install the dependencies first.

```bash
npm install
npm run check:fast
```

For a live walkthrough on your own machine, follow the [setup guide](docs/RUN.md) to fund three isolated Fiber nodes and open their channels.

[Local setup and tests](docs/RUN.md) · [Deployment](docs/DEPLOY.md) · [Build history](docs/BUILD_LOG.md) · [Work completed during the event](docs/BUILT_DURING_EVENT.md)
