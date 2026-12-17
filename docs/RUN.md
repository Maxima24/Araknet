# Run Araknet

[Back to the README](../README.md) · [Architecture](SPEC.md) · [Deployment](DEPLOY.md)

## Check the project without a live payment network

Use Node.js 24. The receipt check and the scale model need no wallet, running node or API key. The dependency installation needs network access.

```bash
node scripts/verify.mjs evidence/receipts.json
node scripts/business/scale-model.mjs
npm install
npm run check:fast
```

The fast suite reads recorded settlement evidence. It leaves checks that require a live stack pending. See [the evidence index](../evidence/README.md).

## Start an isolated testnet stack

Use dedicated testnet nodes with their own ledger. Do not point a second backend at the deployed nodes. Set up and fund the nodes as described below before opening channels. Run the frontend and backend in separate terminals.

Prerequisites: Node.js 24, and three local fnn v0.10.1 nodes (next section).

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

## Fiber nodes (fnn v0.10.1, pinned)

- Linux/VPS: `sudo bash infra/setup-nodes.sh` downloads the pinned fnn v0.10.1, creates
  three nodes (paymaster / AI-service / reseller) with the configs in `infra/nodes/`,
  starts them under systemd, and prints three addresses to fund at
  [faucet.nervos.org](https://faucet.nervos.org) (10,000 CKB each).
- macOS (local dev): `bash infra/run-local-nodes.sh` uses the same layout under `~/.araknet-nodes`,
  plain background processes.
- The `open-channels.mjs` step above waits for ChannelReady (~1–3 min) and records the
  reconciliation baseline.

## Full checks

Run `npm run check:fresh` with an isolated, funded testnet setup. The full run attempts a live payment burst. The [December 14 result](../evidence/fresh-clone.md) used a configured environment. A December 17 run on a separate checkout failed at the live latency step. The local backend was unavailable for other integration checks. The offline receipt check remains independently reproducible.

## Operational scripts

These commands can move testnet funds, restart a backend or update evidence. Run them only in a dedicated test environment.

```bash
node scripts/smoke-test.mjs burst '{"n":20}'      # latency burst → evidence/latency.md
node scripts/failure-lab.mjs kill-restart '{}'    # crash between charge and settle → prove no double-charge
node scripts/export-receipts.mjs                  # → evidence/receipts.json
node scripts/verify.mjs evidence/receipts.json    # offline receipt verification (exit ≠ 0 on tamper)
```

## For Fiber node operators

Customers can scan a QR code, copy an invoice or use the browser wallet. If you run your own fnn node (v0.10.x, CKB testnet), the same doors work from its
JSON-RPC:

1. `connect_peer` to Araknet's node: `/ip4/51.21.195.212/tcp/8228/p2p/QmfAQ3R3HzB45RFbCuJtLsGAnYhHT2m2kx3CWk8AiBvaw4`
   (shown in the app as "Copy our node's address").
2. `open_channel` to pubkey `03f640d96843855716946767be5dd3f5d1f21a09d0eff263585060c30657beb0a3`,
   at least 100 CKB, `public: false`. It is accepted automatically; wait for `ChannelReady`.
3. To buy answers: Answer Packs → "Pay from another Fiber wallet", then `send_payment` with the invoice.
4. To take answers out: Refund → "Send to a Fiber wallet instead", then `new_invoice` (currency `Fibt`)
   for the amount shown, and paste the invoice.

`scripts/outside-node-live.mjs` does all of this against the hosted site, and adds an outside reseller paid by keysend.
