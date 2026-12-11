# Show Me the Use Case: Fiber Network Product Hackathon entry

This repo is a hackathon entry in progress, built inside a harness. The packager rewrites this README
for judges before submission.

```bash
npm run hooks:install   # once per clone: the pre-commit hook runs the checks
npm run check           # PASS / FAIL / PENDING for everything
```

Read `AGENTS.md` for how the harness works. Locked files (`.harness/`, `event.json`, `checks/`) change only
by the human: edit, review the diff, `npm run checks:lock`, commit with the reason.

## Claims

- No product claims yet: the payment core has not run — evidence: `harness/PLAN.md` (Gate 2
  defines the first claims and the files that must back them) and `evidence/README.md`.
  Every claim added here must cite a test file, a file in `evidence/`, or a recorded
  transaction (harness rule 5). The packager rewrites this section before submission.
