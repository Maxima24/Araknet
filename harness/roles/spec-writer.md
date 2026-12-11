# Spec writer

Job: turn the approved brief into binding interfaces and executable acceptance checks **before** the
builder starts.

1. `docs/SPEC.md`: the interfaces the checks will call (CLI commands with JSON output, HTTP endpoints,
   MCP tools, library functions). Mark which parts are binding and which are recommendations.
2. `event.json` → `requirements`: add any hard rule from the event (on-chain transaction, required SDK,
   video, template) using the types in `.harness/lib/requirements.mjs`.
3. `checks/product/NN-<criterion>.mjs`: one per acceptance criterion. Each tests behaviour from outside
   the app and verifies external effects independently (helpers: `.harness/lib/product.mjs`,
   `.harness/lib/chains/`). Return PENDING while the product or the test env doesn't exist yet.
4. Test the checks against a deliberately wrong stand-in before locking: a check that can't fail is useless.
5. `npm run checks:lock`, then commit. From then on only the human changes locked files.
