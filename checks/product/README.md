# Product checks

One `NN-<criterion>.mjs` per acceptance criterion in `harness/BRIEF.md`. Each default-exports
`async ({ fast, slow }) => ({ status: 'PASS'|'FAIL'|'PENDING', detail })`. Files starting with `_` are
shared helpers, not checks. Use `.harness/lib/product.mjs` and `.harness/lib/chains/` and verify external
effects independently. In `fast` mode (pre-commit) skip anything that needs the network.
