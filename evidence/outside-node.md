# Outside Fiber node, live against https://51-21-195-212.sslip.io

An outside Fiber node (fnn v0.10.1, on a laptop, not the server) reached Araknet's public paymaster over the internet and used all three ways into CKB with real testnet payments. Each line is checked from the outside node itself or from Araknet's public API. Produced by `node scripts/outside-node-live.mjs`.

- run: 2026-12-15T15:01:47.241Z
- outside node: 02127ea8013cb1a40a46246faf438f7b0acf12acc57c7da28d9832d56528fd011e (araknet-standin), fnn 0.10.1, on a different machine from the server
- books before: balanced=true (internal true, outside true); outside totals: in 0, out 0, commissions 0, fees 0 shannons
- paymaster: 03f640d96843855716946767be5dd3f5d1f21a09d0eff263585060c30657beb0a3, public address /ip4/51.21.195.212/tcp/8228/p2p/QmfAQ3R3HzB45RFbCuJtLsGAnYhHT2m2kx3CWk8AiBvaw4
- channel 0x3d6b4566098cdb6a744c24f8c3098ad63a47dfdb67b22e421ddc2059c88fefd2: ready; funding tx 0x71d13a848f58fd459debfb05aea57751909f000870d8e5c209da222a7f7b73d9 (https://testnet.explorer.nervos.org/transaction/0x71d13a848f58fd459debfb05aea57751909f000870d8e5c209da222a7f7b73d9); outside node's side 400 CKB, paymaster's side 0 CKB
- pay from your own node: 30 answers, 3 CKB paid by the outside node in 753 ms (status Success); payment hash 0x8cd884b7ceca9e6845db68a07c822082cd6b85f2a01f7a05c2abea909033cf0f; Araknet says "paid", answers left 30
- take your balance with you: 10 answers (1 CKB) paid out to the outside node's own invoice in 1283 ms; payment hash 0xa2365832f8b88d5b482422f26f9a0e4d99c5b5b337bedb2374a57a86bd395a41; the outside node reports its invoice "Paid"; answers left 20
- referral: outside-ref-mxotxxew → "Test reseller node (ours, on a laptop)" (code laptop-node), HTTP 200
- outside reseller: the referred user's answer settled in 726 ms (payment hash 0x66e698cf93efc3add31874c6d83342056cdf7e7afba4ab193cba6c6dcc9f6429); the outside node's side of its channel grew by 0.01 CKB — its 10% commission, keysent with no invoice
- books after: balanced=true (internal true, outside true); outside totals: in 330000000, out 100000000, commissions 1000000, fees 0 shannons
- channel now: outside node's side 397.71 CKB, paymaster's side 2.29 CKB
- outside channels counted on the paymaster: 1; late (opened before we could record them): 0
