# Prior art — closest existing projects

Full research: `research_notes/Sponsored WiFi Pass winning strategy/competitive_field.md` and
`research_notes/Pay per thought AI execution/`.

## Inside this hackathon's field (~18 public repos, Nov 20–Dec 10 2026)

- **≥5 near-identical HTTP-402/L402 micropayment gateways** (fiber-payflow, fiber-ai-meter,
  fibertap-ckb-l402, fiber-meter, fotolista-fiber) — ALL developer plumbing: API gateways that
  meter AI/API calls for developers. Several run SIMULATED Fiber meshes (no shared public LSP).
  None is a consumer product.
- **fiber-paylink** — polished SEA merchant checkout; real browser WASM payments.
- **ZeroBreak** — bounded prepaid venue tab, hold invoices, 3 live FNN nodes on Pudge with
  published funding txs. Closest evidence bar; attendee-funded, not AI.
- **toastmanAu/hack-dec-26** — pay-per-time power outlet on real hardware; honest failure logs.

## Prior ecosystem demos

- **Scryve Reads** (t/10304) — pay-per-read articles, L402 + hold invoices, fnn v0.8.1.
- **Charge-as-You-Go EV** (t/10293) — 0.5 CKB invoice every 5s; author admits server-side simulation.
- **MeterNet** (t/11041, Spark grant) — per-MB Wi-Fi metering; 681 payments, median 293ms, verify
  script + preimage receipts = the published evidence bar to match.
- **AgentPay, Dular, FiberNuts, Spindle/FiberLatch** — all two-party, consumer-self-funds patterns.

## Outside the ecosystem

- **ChatGPT Go** — OpenAI's own down-market move (₹399 India → free year → $8 global): proof the
  $20 subscription fails most of the world, and proof the incumbent answers with cheaper
  subscriptions, not per-use (card rails prevent it).
- **OpenRouter / API aggregators** — pay-per-token for developers with API keys; not consumer.
- No consumer pay-per-answer AI chat app with hidden channel settlement found anywhere (verified
  via competitive research, Dec 10 2026).

## The one-sentence differentiation a judge would repeat

"Five entries built the 402 pipe for developers; Araknet is the first consumer product on top of
that pattern — ChatGPT with no subscription, each answer settling for a fraction of a cent over
Fiber, with a reseller's commission split in the same second, sold to the 95% of daily AI users
who have never paid a cent."

## Differentiation discipline precedent

Spark rejected FiberVPN (Dec 4, t/11300) for insufficient differentiation from MeterNet — "both
use Fiber to charge for network usage." Frame Araknet by WHO PAYS WHAT FOR WHAT (consumer buys
answers; reseller earns per answer; developer gateways sell plumbing), never "another 402 demo."
