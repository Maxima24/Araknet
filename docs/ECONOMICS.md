# What one paid request contributes

[Back to Araknet](../README.md) · [Cost study](../knowledge/business-case.md) · [Original scale model](../scripts/business/scale-model.mjs)

Araknet sells a prepaid pack. The commercial model counts the value of credits consumed during the month. A buyer who uses five credits from a 100-credit pack has consumed Rp450 of service. The other 95 credits are still a customer obligation.

## Follow Rp450 through the business

| Item | Calculation | Rupiah |
| --- | --- | ---: |
| Five credits consumed | 5 × Rp90 | 450.00 |
| Model inference | $0.0082 × Rp18,387 per dollar | (150.77) |
| Shop commission | 10% of usage | (45.00) |
| Collection fee allocated to usage | 0.7% of usage | (3.15) |
| **Contribution before infrastructure** | **55.8% of usage** | **251.08** |

The [billing service](../backend/src/billing.js) pays an AI service node and a reseller node on testnet. This commercial model assumes Araknet operates the AI service and pays the upstream model API bill. The service payment is an internal transfer in this model. An independent service provider would need a separate wholesale agreement. Testnet CKB amounts are technical evidence, not cash revenue or a market exchange rate.

## How the million-buyer case works

In the high-usage case, each paying buyer makes three five-credit requests per day for 30 days. That is **90 million requests** and **450 million credits**. Araknet would collect the equivalent of Rp40,500 per buyer per month at the demo price.

| Monthly line | USD, rounded |
| --- | ---: |
| Consumed credits | $2,202,643 |
| Model inference | ($738,000) |
| Commission | ($220,264) |
| Collection | ($15,419) |
| Infrastructure | ($6,020) |
| **Contribution after these costs** | **$1,222,940** |

The result is roughly **$1.22 per paying buyer per month** to cover customer acquisition, free answers, payroll, support, fraud, liquidity, compliance, taxes and any other costs. Investor returns depend on how much remains, how long customers stay and the capital required to reach them. This model does not estimate a return on investment.

## What could break the model?

- **Frequency and conversion.** A million active users with 10% paying for a mix of 20 Haiku requests and 10 Sonnet requests produce about $21,177 of monthly contribution. Giving one million new visitors three free Haiku requests each would cost a further $900 in inference alone, assuming all three are used.
- **Response length.** The original study used 36 responses across models with a 1,536-token output cap. It estimates typical costs, not the production average. At $0.0164 per Sonnet call, high-usage contribution falls to $484,940. At $0.022 it becomes a $19,060 loss before overhead. Measure cost by task and quote longer answers before generation.
- **Channel capacity.** Two payments per request imply 180 million payments per month in the high-usage case. A peak at three times the average requires about 208 payments per second. The [20-payment latency test](../evidence/latency.md) cannot establish sustained throughput. Benchmark concurrent channels, liquidity exhaustion, recovery and API quotas before expansion.
- **Retail distribution.** At ten buyers per shop consuming one 100-credit pack each per month, the shop earns Rp9,000 a month. The pilot must establish whether that is worth the effort for the retailer. At that density, one million buyers would require 100,000 active counters. Test channel density and repeat sales before assuming national reach.

## Reproduce the sensitivity table

Run this JavaScript with Node.js. The 90-request baseline uses the [repository assumptions](../scripts/business/scale-model.mjs). The mixed basket and higher inference costs are additional scenarios. Infrastructure uses the same estimated $60 per server, threefold peak, 20 payments per node pair per second and database allowance. Nonpaying traffic and customer acquisition costs are excluded.

```js
const cases = [
  // buyers, monthly Haiku calls, monthly Sonnet calls, Sonnet cost in USD
  [100000, 20, 10, 0.0082],
  [1000000, 20, 10, 0.0082],
  [1000000, 0, 90, 0.0082],
  [1000000, 0, 90, 0.0164],
  [1000000, 0, 90, 0.0220]
]
for (const [buyers, haiku, sonnet, cost] of cases) {
  const revenue = buyers * (haiku + 5 * sonnet) * 90 / 18387
  const inference = buyers * (haiku * 0.0003 + sonnet * cost)
  const peak = buyers * (haiku + sonnet) * 3 / (30 * 86400)
  const servers = Math.ceil(peak / 20) + Math.ceil(2 * peak / 20)
  const infrastructure = servers * 60 + (buyers >= 1000000 ? 5000 : 500)
  const contribution = revenue * (1 - 0.10 - 0.007) - inference - infrastructure
  console.log(buyers, haiku, sonnet, cost, Math.round(revenue),
    Math.round(contribution), (100 * contribution / revenue).toFixed(1) + '%')
}
```
