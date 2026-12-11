# Instructions for every coding agent

This repo is a hackathon entry built inside a **harness**. Event: **Show Me the Use Case: Fiber Network Product Hackathon**.
Deadline: **Sat, 19 Dec 2026, 00:59 (Lagos)**. Event facts and requirements: `event.json` and `knowledge/`.
Read this file fully before doing anything.

## The brief comes first

The approved idea, scope, acceptance criteria and demo script are in `harness/BRIEF.md`. **If its status
is not `APPROVED`, write no product code.** Product code lives only in: `backend/`, `frontend/`, `infra/`, `scripts/`.

## Roles (one per session; say which you are in your first message)

| Role | May edit | Must not edit | File |
|---|---|---|---|
| Strategist | `harness/BRIEF.md` (draft only), `knowledge/` | code, `checks/`, `event.json` | `harness/roles/strategist.md` |
| Spec writer | `docs/SPEC.md`, `checks/product/`, `event.json` requirements (only before the lock) | product code | `harness/roles/spec-writer.md` |
| Builder | product dirs, tests next to code, `harness/PLAN.md` progress | `checks/`, `event.json`, `.harness/`, `harness/BRIEF.md`, `evidence/attestations.json` | `harness/roles/builder.md` |
| Breaker | `harness/findings/`, failing tests under `tests/attacks/` | product code | `harness/roles/breaker.md` |
| Packager | `README.md`, `docs/`, `evidence/links.json`, `evidence/onchain.json` | product code, `checks/` | `harness/roles/packager.md` |

Agents never grade their own work: the builder is judged by locked checks written before the code, by
the breaker, and by the human.

## Non-negotiable rules

1. **No fakes in shipped code.** No mock data, stubbed responses, hardcoded results, placeholder values,
   `TODO`/`FIXME` or lorem ipsum in product dirs. Test doubles live only in test files.
2. **Truth comes from outside the app.** Tests of external effects (payments, API calls, deployments)
   verify them through an independent source, never the app's own state.
3. **Never edit locked files** (`.harness/`, `event.json`, `checks/` once `checks/CHECKSUMS` exists). If a
   check is wrong, write `harness/findings/NNN-<slug>.md` and stop. The human decides.
4. **Scope is fixed by the brief.** Ideas outside it go under "Proposed" in `harness/PLAN.md`, not into code.
5. **Every README claim cites evidence**: a test file, a file in `evidence/`, or a recorded transaction.
6. **Works from a fresh clone.** `npm run check:fresh` must pass; a judge's machine is the real test.
7. **Docs, not memory.** Use the pinned docs in `knowledge/`. If an API isn't documented there, say so.
8. **Keys and money.** Never generate, print, log or commit private keys, seed phrases or API tokens.
   Real-money actions are run by the human.
9. **Platforms are human-only.** No agent registers, submits, votes or posts on the hackathon platform
   or its community channels.
10. **Built during the event.** `docs/BUILT_DURING_EVENT.md` states plainly what predates the event.

## Commands

- `npm run check` — every check: PASS / FAIL / PENDING. FAIL blocks commits (pre-commit hook).
- `npm run check:submit` — the submission gate: anything not PASS fails.
- `npm run check:fresh` — fresh-clone test. `npm run hooks:install` — once per clone.

## Done means

`npm run check:submit` passes, the breaker has no open `blocking` findings, and the human has signed
`evidence/attestations.json`.
