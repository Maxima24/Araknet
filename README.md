# Araknet — pay-per-thought AI on Fiber

ChatGPT without the subscription: every answer costs a fraction of a cent, settled instantly
over a hidden [Fiber](https://github.com/nervosnetwork/fiber) payment channel on CKB testnet.
The user sees "answers left" — never a wallet, never a seed phrase. A reseller commission
settles per answer over its own channel, and every charge carries a cryptographic receipt
(`sha256(preimage) == payment_hash`) verifiable offline by anyone.

Entry for the **Show Me the Use Case: Fiber Network Product Hackathon** (Dec 4–18, 2026).
Built inside a check harness: `npm run check` reports PASS / FAIL / PENDING against the 8
locked acceptance criteria in `checks/product/`. See `docs/SPEC.md` for the architecture and
`AGENTS.md` for the harness rules.

## REAL vs SIMULATED

| Element | Status |
|---|---|
| LLM answers | **REAL** — Anthropic or any OpenAI-compatible provider (DeepSeek, …), configured at runtime from the operator dashboard |
| Per-answer settlement | **REAL** — Fiber payment channels, fnn v0.10.1, CKB Pudge testnet; invoice per answer, `sha256` preimage receipts |
| Reseller commission split | **REAL** — separate channel payment per settled answer |
| Cash-out refund | **REAL** — reverse channel payment of the unused balance |
| Reconciliation | **REAL** — ledger totals must equal channel deltas read from the nodes themselves |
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

## Claims

- No product claims yet: the payment core has not run — evidence: `harness/PLAN.md` (Gate 2
  defines the first claims and the files that must back them) and `evidence/README.md`.
  Every claim added here must cite a test file, a file in `evidence/`, or a recorded
  transaction (harness rule 5). The packager rewrites this section before submission.
