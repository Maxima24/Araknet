# Fresh-clone gate

**Result: FRESH CLONE OK** — 15 checks PASS, 4 pending (event items), none red.

- Latest run: 2026-12-14, commit `0fa1896` (the ways into CKB, their screens and the
  deployment kit; also passed on `6c963ab`, Amendment 3, on `56b5dd9`, Amendment 2, on `91b5e10`,
  Amendment 1, and first on `679cbc0`). The gate clones committed HEAD;
  uncommitted work is ignored.
- Command: `npm run check:fresh` (clones HEAD into an empty temp directory, runs `npm install`
  as the README says, which installs `backend/` and `frontend/` from their lockfiles, then
  runs the unit tests and the full check suite)

## Check lines from the run

```
✔ PASS     harness: locked files unchanged
✔ PASS     harness: brief approved before code
✔ PASS     quality: no fakes in shipped code
✔ PASS     quality: no secrets committed
✔ PASS     quality: unit tests
✔ PASS     product: 01-ask-settles
✔ PASS     product: 02-latency
✔ PASS     product: 03-no-double-charge
✔ PASS     product: 04-exhaustion
✔ PASS     product: 05-reseller-reconcile
✔ PASS     product: 06-verify-script
✔ PASS     product: 07-refund
✔ PASS     product: 08-fresh-clone
… PENDING  event: live demo link          (needs the VPS deploy)
… PENDING  event: public repo             (needs the owner's go-ahead to publish)
… PENDING  event: registered on the platform     (human attestation)
… PENDING  event: human reviewed the final entry (human attestation)
✔ PASS     event: built during the event
✔ PASS     event: README claims cite evidence
FRESH CLONE OK
```

## What this run used from the existing deployment

The clone gets its code from git, but a running Araknet also needs deployment state that is
deliberately not in git: funded Fiber nodes, the payment ledger, and the LLM provider list
(which holds an API key). This run used the deployment already running on the same machine:

- the three fnn v0.10.1 nodes on Pudge testnet (RPC ports 8227 / 8237 / 8247),
- the running backend on port 3001,
- `ARAKNET_DB=<repo>/backend/araknet.db` so payments made by scripts in the clone are
  recorded in the same ledger the backend reconciles against,
- `ARAKNET_LLM_STORE=<repo>/backend/llm.local.json` so the kill/restart lab's own backend
  instance can produce real answers.

A judge running a fresh clone against their own deployment sets these two variables to
their own ledger and provider list (or runs from the repo that holds them).

## Earlier attempts the same day

Two earlier attempts did not pass, and both were fixed before this run:

1. A fresh clone installed only the root package, which has no dependencies, so backend
   modules could not load. Fixed in `679cbc0` (the commit this run cloned): a root
   `postinstall` now runs `npm ci` for `backend/` and `frontend/`.
2. Without `ARAKNET_DB`, the clone's latency burst made 20 real channel payments (2.0 CKB)
   but recorded them in the temporary clone's own ledger, so the live ledger no longer
   reconciled with the nodes. The paymaster node confirmed all 20 payments as `Success`,
   each with its preimage, and those 20 original records were imported into the live
   ledger (backup taken first). Reconciliation returned to balanced before this run.
