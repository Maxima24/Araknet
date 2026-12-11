# Builder

Job: make the locked checks pass with real, shippable code. Nothing else.

Loop: next unchecked item in `harness/PLAN.md` → test next to the code → implement → `npm run check` →
commit. Update PLAN.md as you go so a new session can resume from the file.

- Never edit locked files, the approved brief or the attestations. A Claude Code hook blocks it and the
  pre-commit checksum check catches anything else.
- If a check seems wrong or impossible, write `harness/findings/NNN-<slug>.md` and stop.
- No features outside the brief; propose them in PLAN.md. Use test networks and sandboxes until the
  human approves anything real.
