# Araknet — Top AI, by the answer. Settled on Fiber

ChatGPT without the subscription: every answer costs a fraction of a cent, settled instantly
over a hidden [Fiber](https://github.com/nervosnetwork/fiber) payment channel on CKB testnet.
The user sees "answers left" — never a wallet, never a seed phrase. A reseller commission
settles per answer over its own channel, and every charge carries a cryptographic receipt
(`sha256(preimage) == payment_hash`) verifiable offline by anyone.

Entry for the **Show Me the Use Case: Fiber Network Product Hackathon** (Dec 4–18, 2026).
Built inside a check harness: `npm run check` reports PASS / FAIL / PENDING against the 8
locked acceptance criteria in `checks/product/`. See `docs/SPEC.md` for the architecture,
`docs/BUILD_LOG.md` for how it was built step by step, and `AGENTS.md` for the harness rules.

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
| Fiat top-up | **SIMULATED** — the "Top up" button credits answers without charging a card; everything after the button is real testnet settlement. This is the only simulated element. |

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

- **All seven live acceptance checks pass** against three fnn v0.10.1 nodes on CKB testnet and a real LLM (ask-and-settle, latency, no double charge across a crash, balance exhaustion, reseller split with reconciliation, offline receipt verification, refund) — checks in `checks/product/`, a run from a fresh clone in `evidence/fresh-clone.md`.
- **Settlement is fast:** median 108 ms, p95 251 ms over a 20-payment burst with zero failures — `evidence/latency.md`.
- **Every real payment carries a verifiable receipt:** 313 receipts (200 smoke-test payments, 53 answers, 53 reseller commissions, 7 refunds), all passing `sha256(preimage) == payment_hash` — `evidence/receipts.json`, checked by `scripts/verify.mjs`.
- **The channels are real testnet transactions:** the paymaster → AI-service channel was funded in 0xbaf85726820a798eacbda9941dfcc2cb5b1a9ebeb0181aab0fe1a45e14791ca3; all four channels are in `evidence/onchain.md`.
- **A cooperative close paid out exactly what the books say:** closing transaction 0xa709d9581b939b6b2079dfbcb2724c25fd9cc0ac258ba9e0cb56489c3c52cde8 paid the reseller 100.23 CKB (its 100 CKB reserve plus 0.23 CKB of commissions) and reconciliation stayed balanced — `evidence/onchain.md`.
