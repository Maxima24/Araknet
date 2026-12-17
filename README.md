# Araknet — Top AI, by the answer. Settled on Fiber

Top models (Claude, GPT, Gemini), one answer at a time, bought in rupiah the way people buy
pulsa. Use free AI every day, and when an answer matters, buy just that one: no subscription,
no card, no crypto on screen. Each answer is paid for separately over a
[Fiber](https://github.com/nervosnetwork/fiber) payment channel on CKB testnet. The user sees
"answers left", never a wallet or a seed phrase. The reseller who sold the pack earns 10% of
every answer as its own Fiber payment. Every charge carries a receipt anyone can check
(`sha256(preimage) == payment_hash`), offline or in the browser.

Entry for the **Show Me the Use Case: Fiber Network Product Hackathon** (Dec 4–18, 2026).
Built inside a check harness: `npm run check` reports PASS / FAIL / PENDING against the 8
locked acceptance criteria in `checks/product/`. See `docs/SPEC.md` for the architecture,
`docs/BUILD_LOG.md` for how it was built step by step, and `AGENTS.md` for the harness rules.
The business case, with measured cost per answer for each model, is in
`knowledge/business-case.md`.

## Watch the three-minute demo

[![Araknet — Top AI, by the answer. Open the three-minute walkthrough.](docs/demo/preview.jpg)](docs/demo/Araknet-3-Minute-Demo.mp4)

[Open the video (MP4, 39 MiB)](docs/demo/Araknet-3-Minute-Demo.mp4) · [English subtitles (SRT)](docs/demo/Araknet-3-Minute-Demo.en.srt)

Follow a job applicant as she rewrites her CV, verifies the two Fiber payments behind the request and finds a writing tutorial.

| Start | What to look for |
| --- | --- |
| 0:00 | Why she picks a prepaid answer pack |
| 0:29 | Simulated top-up and three free answers |
| 0:38 | Model selection, CV rewrite and balance change from 103 to 98 |
| 1:13 | Provider payment and reseller commission |
| 1:29 | How the browser verifies both receipts |
| 1:42 | A one-answer search and a tutorial beside the chat |
| 2:04 | Three Fiber nodes and the reconciliation check |
| 2:20 | Refund of unused paid answers on a separate demo account |
| 2:34 | Optional Fiber wallet invoice, shown without paying |

The rupiah top-up is simulated. Fiber payments run on CKB testnet. The video includes AI narration and on-screen captions.

If GitHub shows a file preview, select **Download raw file**. To watch offline, open the MP4 with the SRT file in the same folder.

## For judges: 2 minutes

Open **https://51-21-195-212.sslip.io**. No sign-up is needed.

| # | Do this | What it proves |
|---|---|---|
| 1 | Click **Start asking**. A note says "3 answers on us". | A new user starts with no wallet, card or account. The 3 starter answers are paid by the operator |
| 2 | Ask anything with **Claude Haiku** (1 answer). Watch "answers left" go 3 → 2 | The answer was paid for over Fiber before it was shown: one channel payment from the paymaster node to the AI-service node |
| 3 | Click **Verified response** under the answer, then **Verify** | Answer Details: how fast the payment settled ("Paid in … ms"), the model and the answers used. Verify checks this answer's receipt in your browser |
| 4 | Open **Answer Packs**, choose a pack, then **Add answers** (simulated top-up, labelled). Pick **Claude Opus** (10 answers) and ask | A top-model price is a whole number of answers. A 10-answer reply is **one** Fiber payment of 10× the answer price |
| 5 | Open **Proof & Receipts** and click **Verify all** | Every answer has a second row: the reseller's 10% commission, a separate Fiber payment. Your browser recomputes `sha256(preimage)` for every receipt and compares it with the payment hash, so nothing here relies on trusting our server |
| 6 | Open **https://51-21-195-212.sslip.io/status** | The three Fiber nodes are live, with channels ready, the last settle time, and **Books: Balanced** (the ledger equals the channel movements the nodes report) |
| 7 | **Activity → Request refund → Return answers** | Unused bought answers go back as a real Fiber payment. Starter answers are not refundable |

On chain: the channel funding transactions and a cooperative close that paid out exactly what
the books say are in [On-chain proof](#on-chain-proof). How it makes money at 1,000 users and at 10
million is in [Business model](#business-model).

## REAL vs SIMULATED

| Element | Status |
|---|---|
| LLM answers | **REAL** — Anthropic or any OpenAI-compatible provider (DeepSeek, …), configured at runtime from the operator dashboard |
| Per-answer settlement | **REAL** — Fiber payment channels, fnn v0.10.1, CKB Pudge testnet; invoice per answer, `sha256` preimage receipts |
| Reseller commission split | **REAL** — separate channel payment per settled answer |
| Cash-out refund | **REAL** — reverse channel payment of the unused balance |
| Reconciliation | **REAL** — ledger totals must equal channel deltas read from the nodes themselves |
| Model choice, price per model | **REAL** — the user picks a model; one priced at 3 answers is a single channel payment of 3× the answer price, with a 3× commission |
| Links and documents in the side panel | **REAL** — pages and PDFs are fetched and cleaned by Araknet's server (public addresses only); PDFs render in Araknet's own viewer (pdf.js); AI-written documents open in the same panel |
| Ask about this page | **REAL** — the open page is read by Araknet's server and given to the model with the question; charged and settled over Fiber like any answer, with the page address bound into the receipt |
| Top models by the answer | **REAL** — Claude Haiku (default, 1 answer), GPT-6.2 Sol and Claude Sonnet (5), Gemini 4 Neon (7), Claude Opus (10); prices set from measured cost per answer; a 10-answer reply is one Fiber payment |
| Starter answers | **REAL** — a new visitor gets 3 answers once, paid by the operator; limited per address and per day; never refundable |
| Verify and live status | **REAL** — the browser recomputes sha256(preimage) against each payment hash; a public status page reads the nodes and the books live |
| Ways into CKB | **REAL** — from an outside Fiber node on another machine, over the internet to the public paymaster: pay for answers from your own node, cash out answers to your own node's invoice, and a reseller node paid 10% per answer by keysend — `evidence/outside-node.md` |
| Fiber wallet in the browser (`/wallet`) | **REAL** — the page runs a Fiber node (fiber-js 0.10.1, WASM) with keys made and kept in the browser; it opens its own channel to Araknet's node over secure WebSocket, buys answers, sends answers back and closes, all on CKB testnet — `evidence/browser-wallet.md`. Funding it: from JoyID, MetaMask, UniSat or OKX (CCC), or the faucet |
| Fiat top-up | **SIMULATED** — the "Top up" button credits answers without charging a card; everything after the button is real testnet settlement. This is the only simulated element. |

## How Araknet compares

Other Fiber entries closest to Araknet, as of a read-only scan on 2026-12-13 (Meter's page re-read
on 2026-12-16). Rival facts come from their public READMEs and live pages, which are linked. Their
numbers are their own. Ours come from the files cited.

| | **Araknet** | [Meterline](https://github.com/AdminNull0/meterline) | [Meter](https://meter.heclab.xyz) | [Blitz](https://github.com/Ritik200238/blitz) | [Fiber PayLink](https://github.com/masboyalexandria/fiber-paylink) |
|---|---|---|---|---|---|
| What it is | Top-model AI answers for people who don't use crypto, sold through resellers | Pay per AI answer, for freelancers and students | Consumer AI chat, paid while it streams | AI agents pay people for micro-tasks | Payment links for Indonesian sellers |
| What the user sees | "Answers left", prices in rupiah or rupees, with a US-dollar hint beside them | Prices in CKB | Prices in CKB; free chat with no account; a wallet for paid models | Stablecoin amounts (RUSD), a browser node | A browser Fiber node |
| Models | Claude Haiku / Sonnet / Opus, GPT-6.2 Sol, Gemini 4 Neon, DeepSeek | Small open models (Llama-3.2-3B, Nemotron) | 6 tiers of its own (Lite free; Auto, Flash, Pro, Max; Research with web search) | — | — |
| Price | Fixed per model, shown before asking; one Fiber payment per answer | Per answer (Quick / Deep) | Per ~100-token chunk while streaming | Per task | Per link |
| Reseller / platform cut over Fiber | **10% per answer, automatic, its own payment** (check 05) | No | No | — | 1% platform fee as its own payment, pasted by the merchant |
| Refund of unused balance | **Yes, a real Fiber payment** (check 07) | Not in README | — (the money stays in the user's own channel) | Refund after a forced close | — |
| Books checked against the nodes | **Yes, live on /status** (`backend/src/billing.js`) | Not documented | Not documented | Yes, every 30 s, plus a chaos test | Not documented |
| Receipt check in the browser | Yes, Verify all | Public receipts ledger | Receipts with hash and amount | Yes | Evidence manifest of tx hashes |
| Settle time | **Median 108 ms, p95 251 ms** (`evidence/latency.md`) | ~0.5 s | Not published | 70–207 ms | Not published |
| Who holds the keys | The operator for rupiah packs (prepaid credit, like airtime); **the user** for the optional Fiber wallet in the browser or their own node | One server-side payer node | **The user** (their own wallet, or one made by email sign-in) | **The user** (browser nodes) | **The user** (browser nodes) |
| Public Fiber network | Our paymaster node is public (`/ip4/51.21.195.212/tcp/8228`, plus secure WebSocket for browser wallets); an outside node on another machine opened a channel to it and paid, cashed out and earned commission over it (`evidence/outside-node.md`). Routing through third-party hubs: not yet | **Public channel** | **Payment node on the public graph** | **Routes over the public network** | **Routes via a public hub** |
| Live link | **https://51-21-195-212.sslip.io** (live since Dec 15) | **Yes, 24/7** | **Yes** | Not yet (Dec 13) | **Yes** |

**Where we lead:** a consumer never touches crypto; top models at a price known before
asking; a reseller paid per answer automatically; refunds; books proven against the nodes;
settlement in a median of 108 ms; on-chain funding and a cooperative close with an exact payout.
**Where they lead:** Meter, Blitz and PayLink give users their own keys and route over the
public Fiber network. Meter streams with a Stop button, has a free tier with no account, and web search. Meterline is filed
with a video and has been live 24/7. Blitz has the most engineering (445 commits).

## Business model

Araknet sells AI the way airtime is sold: prepaid, in small amounts, at the counter. One answer
is Rp90 (≈US$0.0049); top models cost 5–10 answers. The counter that sold the pack earns 10% of
every answer, paid to its own Fiber node as the answer settles.

- **Every answer pays for itself.** It is prepaid, carries its own model cost and its own
  reseller cut, and settles with no per-payment fee. Typical margin after both: 51–84% by model,
  measured on 36 real answers.
- **The margin holds at any size.** With light top-model users, profit before staff is ~US$1,200
  a month at 1,000 users and ~US$12M a month at 10 million, a 53–56% margin either way.
  Break-even is about 50 users on today's single server; infrastructure is 2.7% of revenue at
  1,000 users and under 0.3% from 100,000 up. Re-run it with your own assumptions: `node scripts/business/scale-model.mjs`.
- **Nothing is locked; everything is metered.** No feature sits behind a tier. Reading pages and
  PDFs in the side panel is free; anything that calls a model costs answers in proportion to
  its cost.
- **Not done yet:** pricing very long answers by length (proposed: one answer per 1,000 words),
  and a real rupiah top-up. Until length pricing ships, a maximum-length top-model answer can
  cost more than its price.

The investor case, with the vision and sourced market facts, is in
`knowledge/investor-case.md`. The full numbers and risks are in `knowledge/business-case.md`.

## Run

Prerequisites: Node.js ≥ 20, and three local fnn v0.10.1 nodes (next section).

```bash
npm install                             # installs backend/ and frontend/ from their lockfiles
cp backend/.env.example backend/.env    # set ADMIN_TOKEN; LLM key comes via the dashboard
node scripts/open-channels.mjs          # once nodes are funded: opens channels + baseline
npm start --prefix backend              # API on http://localhost:3001
npm run dev --prefix frontend           # app on http://localhost:3000 (chat at /chat)
                                        # operator console at http://localhost:3000/admin
```

Add one or more LLM providers in the operator console (your `ADMIN_TOKEN` unlocks it):
Anthropic, or any OpenAI-compatible API such as OpenRouter or DeepSeek. Keys are stored
server-side in a gitignored file, never in the repo.

### Fiber nodes (fnn v0.10.1, pinned)

- Linux/VPS: `sudo bash infra/setup-nodes.sh` — downloads the pinned fnn v0.10.1, creates
  three nodes (paymaster / AI-service / reseller) with the configs in `infra/nodes/`,
  starts them under systemd, and prints three addresses to fund at
  [faucet.nervos.org](https://faucet.nervos.org) (10,000 CKB each).
- macOS (local dev): `bash infra/run-local-nodes.sh` — same layout under `~/.araknet-nodes`,
  plain background processes.
- Then: `node scripts/open-channels.mjs` waits for ChannelReady (~1–3 min) and records the
  reconciliation baseline.

### Operational scripts

```bash
node scripts/smoke-test.mjs burst '{"n":20}'      # latency burst → evidence/latency.md
node scripts/failure-lab.mjs kill-restart '{}'    # crash between charge and settle → prove no double-charge
node scripts/export-receipts.mjs                  # → evidence/receipts.json
node scripts/verify.mjs evidence/receipts.json    # offline receipt verification (exit ≠ 0 on tamper)
```

### For Fiber node operators

The app never shows commands: people pay by QR code or a copied invoice, or use the Fiber wallet
in the browser. If you run your own fnn node (v0.10.x, CKB testnet), the same doors work from its
JSON-RPC:

1. `connect_peer` to Araknet's node: `/ip4/51.21.195.212/tcp/8228/p2p/QmfAQ3R3HzB45RFbCuJtLsGAnYhHT2m2kx3CWk8AiBvaw4`
   (shown in the app as "Copy our node's address").
2. `open_channel` to pubkey `03f640d96843855716946767be5dd3f5d1f21a09d0eff263585060c30657beb0a3`,
   at least 100 CKB, `public: false`. It is accepted automatically; wait for `ChannelReady`.
3. To buy answers: Answer Packs → "Pay from another Fiber wallet", then `send_payment` with the invoice.
4. To take answers out: Refund → "Send to a Fiber wallet instead", then `new_invoice` (currency `Fibt`)
   for the amount shown, and paste the invoice.

`scripts/outside-node-live.mjs` does all of this against the hosted site, and adds an outside reseller paid by keysend.

## Timings

Measured on the hosted site on 2026-12-15 from headless Chrome on a Mac over home internet.
The full record, raw outputs and the stage-by-stage breakdown are in `evidence/timings.md`; the
scripts are in `scripts/timing/`.

| What the person does | Wait |
|---|---|
| Ask a question: the Fiber payment behind the answer | **118 ms** median (last 50 answers on the hosted site) |
| A long answer (1,500 words from GPT-6.2 Sol) | **38 s** for the model to write it, then the payment as above |
| Buy 10 answers from the browser wallet's channel | **1.3–1.8 s** |
| Get 5 answers back into the browser wallet | **0.8 s** |
| Pay for 30 answers from an outside Fiber node | **753 ms** |
| Open the browser wallet: node up and connected to Araknet | **9–12 s** the first time, **6.5–7 s** after |
| Open a channel, once per wallet | **62–86 s** in the latest runs, median 78 s (was 83–105 s). It takes **~11 s** to build and sign the funding transaction (was 19–26 s). The rest is seven CKB blocks: CKB proposes the transaction and commits it 2 blocks later, then Fiber waits 4 more blocks. The page ticks off each checkpoint as it happens |
| Close the channel | **13–66 s**, median 28 s |
| Open a link or PDF in the side panel | **0.7–4.3 s**; **38 of 39** kinds of link open inside the panel (was 24) |
| A site that turns Araknet's reader away | **1–3 s** to say so, **9–12 s** to show the Internet Archive's copy |
| A YouTube search, channel or hashtag link in the side panel | **0.5–1.0 s** to list its videos, each playing in the panel; a link to one video is checked in **0.5 s** |
| The demo video's prompts (one run each) | Claude Sonnet CV rewrite **4.0 s**; Claude Haiku video search **2.0 s** |
| 113 popular sites in the side panel | real content for **89** (was 68), dead ends **9** (was 21); pages that are lists show their headlines in **0.6–4.6 s** |
| Devpost (its pages show servers a bot check) | **0.6–0.9 s** for its hackathon list, from Devpost's public feed; **3.4–4.3 s** for a hackathon's details when the Internet Archive has no copy of its page |

The step a consumer repeats, paying for an answer, takes milliseconds. Opening a channel is
once per wallet. Araknet's part of it, building and signing the funding transaction, halved once
the paymaster and the browser wallet read the chain through `infra/ckb-rpc-cache`. Most of the
rest is CKB block time and Fiber's fixed 4-confirmation wait, which no setting in fnn 0.10.1
shortens. So the page shows each checkpoint with proof from the chain: the transaction, its
block, each confirmation as it lands, and CKB's latest block. A slow testnet block then reads
as waiting, not broken.

![The channel opening's checkpoints](evidence/timings/opening-checkpoints-confirming.png)

## On-chain proof

Payments inside a channel are off chain; opening and closing a channel are real CKB
transactions. Araknet's four channels and one cooperative close, all on CKB Pudge testnet
(full detail and the payout-vs-ledger check in `evidence/onchain.md`):

| Channel | Transaction |
|---|---|
| paymaster → AI service (answers), funding | [`0xbaf85726…791ca3`](https://testnet.explorer.nervos.org/transaction/0xbaf85726820a798eacbda9941dfcc2cb5b1a9ebeb0181aab0fe1a45e14791ca3) |
| paymaster → reseller (commissions), funding | [`0x8fddc45e…8bfca9`](https://testnet.explorer.nervos.org/transaction/0x8fddc45e8f4dccd7fd1c24e908d3a76e333ab085e19cff634c902f112f8bfca9) |
| AI service → paymaster (refunds), funding | [`0xb616a741…f35ac2`](https://testnet.explorer.nervos.org/transaction/0xb616a741904fa0a9019091bad3f2a727a545bf86647a029f5db6948f7df35ac2) |
| paymaster → reseller (duplicate), funding | [`0xb4b8633e…8cd9c0`](https://testnet.explorer.nervos.org/transaction/0xb4b8633e4b313076e1da7daa84effbcb37240eca319a6419ba61ec0a638cd9c0) |
| paymaster → reseller (duplicate), **cooperative close** | [`0xa709d958…52cde8`](https://testnet.explorer.nervos.org/transaction/0xa709d9581b939b6b2079dfbcb2724c25fd9cc0ac258ba9e0cb56489c3c52cde8) |

## Claims

Every claim cites a file in this repo or an on-chain transaction.

- **All eight locked acceptance checks pass** against three fnn v0.10.1 nodes on CKB testnet and a real LLM (ask-and-settle, latency, no double charge across a crash, balance exhaustion, reseller split with reconciliation, offline receipt verification, refund, and the whole run from a fresh clone) — checks in `checks/product/`, the fresh-clone run in `evidence/fresh-clone.md`.
- **A Fiber wallet inside the web page works end to end on the hosted site:** headless Chrome opened `/wallet`, the page started its own Fiber node in about 5–8 s and reached Araknet's node over secure WebSocket; funded with 300 testnet CKB, it opened a 238 CKB channel (funding tx 0x7b3fd8084b1650497e1c3867b1f039b6fc11ab7b40285c061dbf01b181496167), bought 10 answers (settled in under 2 s from the click), took 5 back into the channel, and closed cooperatively (closing tx 0xb7eed635d0e806a41b730e14bc81bb9cdd3e7b43f315a3f97cc9a1bc5fd3b030), with 237.5 CKB back at its address; neither private key appeared in any of the page's 78 requests and websocket frames; books balanced throughout — `evidence/browser-wallet.md`, screenshots in `evidence/browser-wallet/`. Not yet tried: Safari and iPhone.
- **An outside Fiber node used all three ways into CKB on the hosted site:** from another machine, over the internet, it opened its own channel to the public paymaster (funding tx 0x71d13a848f58fd459debfb05aea57751909f000870d8e5c209da222a7f7b73d9), paid for 30 answers in 753 ms, received a 10-answer cash-out on its own invoice, and earned a reseller's 10% by keysend; the books balanced before and after, with the outside money counted separately — `evidence/outside-node.md`.
- **The business makes money at 1,000 users and at 10 million:** every answer is prepaid and carries its own model cost (measured on 36 answers) and reseller cut, so the margin stays at 53–56% from 1,000 to 10 million light users, and break-even is about 50 users on one server; length pricing for very long answers is proposed, not built — `scripts/business/scale-model.mjs`, `knowledge/business-case.md`.
- **Settlement is fast:** median 108 ms, p95 251 ms over a 20-payment burst with zero failures — `evidence/latency.md`.
- **What people wait for, measured on the hosted site:** each answer's Fiber payment settles in a median 118 ms; buying 10 answers from the browser wallet takes 1.3–1.8 s and getting 5 back 0.8 s; the browser wallet connects in 9–12 s the first time and 6.5–7 s after; opening a channel takes 89–105 s once per wallet (funding transaction 0x1362961a0ddbb91a4c754cca71d55b817ba9fbe04f70f068c082440eae2cb0b6 committed 54 s after the click, ready at 89 s); a channel held open 10 minutes never dropped — `evidence/timings.md`, raw outputs in `evidence/timings/`.
- **Every real payment carries a verifiable receipt:** 313 receipts (200 smoke-test payments, 53 answers, 53 reseller commissions, 7 refunds), all passing `sha256(preimage) == payment_hash` — `evidence/receipts.json`, checked by `scripts/verify.mjs`.
- **The channels are real testnet transactions:** the paymaster → AI-service channel was funded in 0xbaf85726820a798eacbda9941dfcc2cb5b1a9ebeb0181aab0fe1a45e14791ca3; all four channels are in `evidence/onchain.md`.
- **A cooperative close paid out exactly what the books say:** closing transaction 0xa709d9581b939b6b2079dfbcb2724c25fd9cc0ac258ba9e0cb56489c3c52cde8 paid the reseller 100.23 CKB (its 100 CKB reserve plus 0.23 CKB of commissions) and reconciliation stayed balanced — `evidence/onchain.md`.
