# Fiber wallet in a browser, live against https://51-21-195-212.sslip.io

A Fiber node running inside a web page (fiber-js 0.10.1, WASM) on the hosted site: created, funded with testnet CKB, then a real channel with Araknet's node over secure WebSocket — buy answers, send answers back, close. Each line is checked from the page's own node, Araknet's public API or CKB testnet. Screenshots in `evidence/browser-wallet/`. Produced by `node scripts/browser-wallet-live.mjs`.

- run: 2026-12-15T15:19:35.190Z; headless Chrome; Araknet user u_bwmxouktfx
- books before: balanced=true (internal true, outside true); outside totals: in 430000000, out 150000000 shannons
- page is cross-origin isolated (needed for the WASM node): true
- the page started its own Fiber node in 8.1 s and connected to Araknet's node over /dns4/fiber.51-21-195-212.sslip.io/tcp/443/wss/p2p/QmfAQ3R3HzB45RFbCuJtLsGAnYhHT2m2kx3CWk8AiBvaw4 in 14.0 s; browser node 0365f3223f3dca292783da0f8bde48c3a7f9c9109b96ff7c11bb359a20bcd581ac, fiber-js 0.10.1
- wallet address ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqvuaruprpr54wewqz9wmkhmxky7ncat8tsctjxyr
- funded: 300 CKB arrived at the address (54 s after asking)
- "Open a channel with Araknet (238 CKB)": channel 0x8937ba5ee22c1ef9450f5ecc3952997ecd2aa006a3075cafae1fe752d07a2939 ready 108 s after the click; funding tx 0x7b3fd8084b1650497e1c3867b1f039b6fc11ab7b40285c061dbf01b181496167 (https://testnet.explorer.nervos.org/transaction/0x7b3fd8084b1650497e1c3867b1f039b6fc11ab7b40285c061dbf01b181496167); the wallet's side 138 CKB, Araknet's side 0 CKB
- bought 10 answers: 1 CKB paid from the browser's channel (fee 0 CKB), shown as paid 1.8 s after the click; payment hash 0x9a7e9572e7a71e32f7b0634469097c8a1fb5f535e5d395a7b2837acd5e4aa4d7; the browser node says "Success", Araknet says "paid"; answers on Araknet 3 → 13
- sent 5 answers back: 0.5 CKB paid by Araknet into the browser's channel, shown 0.8 s after the click; payment hash 0xae3e3fd93fb9035c3ff3138d4af0791d1484b7f37ebabc0fcf5ee8f45c1765df; the browser node reports its invoice "Paid"; answers on Araknet 13 → 8
- channel before closing: the wallet's side 137.5 CKB, Araknet's side 0.5 CKB
- books with the channel open: balanced=true (internal true, outside true); outside totals: in 530000000, out 200000000 shannons
- closed cooperatively: 237.49999472 CKB came back to the wallet's address 23 s after the click (closing tx 0xb7eed635d0e806a41b730e14bc81bb9cdd3e7b43f315a3f97cc9a1bc5fd3b030, https://testnet.explorer.nervos.org/transaction/0xb7eed635d0e806a41b730e14bc81bb9cdd3e7b43f315a3f97cc9a1bc5fd3b030); the address now holds 299.49999008 CKB
- the wallet's address on chain, in order: 0xcfa899430cd1353a2e801bc992d41a82323adcc05e9ca57a0e730e74a8b68853 (CKB sent in); 0x7b3fd8084b1650497e1c3867b1f039b6fc11ab7b40285c061dbf01b181496167 (channel funding); 0xb7eed635d0e806a41b730e14bc81bb9cdd3e7b43f315a3f97cc9a1bc5fd3b030 (channel close)
- books after: balanced=true (internal true, outside true); outside totals: in 530000000, out 200000000 shannons
- keys stay in the browser: of 78 requests and websocket frames the page sent, 0 contained either private key

## An earlier run, same day (before a wording fix on the page)

The same script, run once before the page's note about the channel reserve was corrected. Same result.

- run: 2026-12-15T15:11:58.512Z; headless Chrome; Araknet user u_bwmxoub12l
- books before: balanced=true (internal true, outside true); outside totals: in 330000000, out 100000000 shannons
- page is cross-origin isolated (needed for the WASM node): true
- the page started its own Fiber node in 5.4 s and connected to Araknet's node over /dns4/fiber.51-21-195-212.sslip.io/tcp/443/wss/p2p/QmfAQ3R3HzB45RFbCuJtLsGAnYhHT2m2kx3CWk8AiBvaw4 in 11.5 s; browser node 032d829b3e200f933b5af24c362ebe5f339960ce0681b67c7c8398428ef2e45a3e, fiber-js 0.10.1
- wallet address ckt1qzda0cr08m85hc8jlnfp3zer7xulejywt49kt2rr0vthywaa50xwsqdc3zq7d8c5j0wmzs8kdrnzzwltwvj2mpczyhkd8
- funded: 300 CKB arrived at the address (53 s after asking)
- "Open a channel with Araknet (238 CKB)": channel 0xeb3c945b435d8f4d0d6bee6b65136d33fdc70c1497ea695e2fd41d342bed86a1 ready 108 s after the click; funding tx 0x54bda9afe7de5441ef245a8ba0a50dbb1442561dd6ce93f057388369ea0377e4 (https://testnet.explorer.nervos.org/transaction/0x54bda9afe7de5441ef245a8ba0a50dbb1442561dd6ce93f057388369ea0377e4); the wallet's side 138 CKB, Araknet's side 0 CKB
- bought 10 answers: 1 CKB paid from the browser's channel (fee 0 CKB), shown as paid 2.3 s after the click; payment hash 0xeef7d5758ccba4c6e36374e9bc9fbefb6699ec7e2241c520684f96b0018feb74; the browser node says "Success", Araknet says "paid"; answers on Araknet 3 → 13
- sent 5 answers back: 0.5 CKB paid by Araknet into the browser's channel, shown 0.8 s after the click; payment hash 0xbbb99c84e4f9fd74029919325702720b891c850bce3fd3ee8a5bb29b8f6b29d1; the browser node reports its invoice "Paid"; answers on Araknet 13 → 8
- channel before closing: the wallet's side 137.5 CKB, Araknet's side 0.5 CKB
- books with the channel open: balanced=true (internal true, outside true); outside totals: in 430000000, out 150000000 shannons
- closed cooperatively: 237.49999472 CKB came back to the wallet's address 34 s after the click (closing tx 0x53899de34fcc6946c730cd3c15baa6fc53e84dbab4bf22dbaf7e12610475516c, https://testnet.explorer.nervos.org/transaction/0x53899de34fcc6946c730cd3c15baa6fc53e84dbab4bf22dbaf7e12610475516c); the address now holds 299.49999008 CKB
- the wallet's address on chain, in order: 0xefd485847a3da198da00b949bf4e7858ed1314f42b248112eb2077ae7ce16c2d (CKB sent in); 0x54bda9afe7de5441ef245a8ba0a50dbb1442561dd6ce93f057388369ea0377e4 (channel funding); 0x53899de34fcc6946c730cd3c15baa6fc53e84dbab4bf22dbaf7e12610475516c (channel close)
- books after: balanced=true (internal true, outside true); outside totals: in 430000000, out 150000000 shannons
- keys stay in the browser: of 77 requests and websocket frames the page sent, 0 contained either private key
