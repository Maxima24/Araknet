# Settlement latency — smoke test burst

- recorded_at: 2026-12-13T11:18:59.647Z
- burst n=20 payments, paymaster → AI-service, direct private channel, CKB Pudge testnet
- amount per payment: 10000000 shannons
- median: 109 ms
- p95: 117 ms · min: 104 ms · max: 117 ms
- failures: 0
- session: smoke_mxlr3ns8 (every payment hash is in the ledger and in evidence/receipts.json)

Latency is wall-clock from send_payment to get_payment == Success, polled at 100 ms.
Reproduce: `node scripts/smoke-test.mjs burst '{"n":20}'`
