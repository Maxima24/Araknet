# Settlement latency — smoke test burst

- recorded_at: 2026-12-13T11:44:51.330Z
- burst n=20 payments, paymaster → AI-service, direct private channel, CKB Pudge testnet
- amount per payment: 10000000 shannons
- median: 108 ms
- p95: 251 ms · min: 103 ms · max: 251 ms
- failures: 0
- session: smoke_mxls0ww1 (every payment hash is in the ledger and in evidence/receipts.json)

Latency is wall-clock from send_payment to get_payment == Success, polled at 100 ms.
Reproduce: `node scripts/smoke-test.mjs burst '{"n":20}'`
