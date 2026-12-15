# Built during the event

Event window: **Dec 4 – Dec 18, 2026** (Show Me the Use Case: Fiber Network Product Hackathon).

All Araknet code in this repository was written inside the event window. The git history is
the evidence — the repository's first commit is the harness initialization on 2026-12-11,
and every product file (backend modules, scripts, frontend, infra) lands in commits dated
Dec 11, 2026 or later: `git log --reverse --format='%ad %s' --date=short`.

What predates the first commit (and is deliberately NOT in this repo):

- Market research and competitive analysis notes (kept local, gitignored; distilled into
  `knowledge/business-case.md` during the event).
- Reading of public references, pinned during the event under `knowledge/pinned/` with
  their sources: the fnn v0.10.1 RPC README, and the public READMEs/notes of prior Fiber
  projects (OjaSnap, ZeroBreak). Patterns were learned from them; no code was copied.

Dependencies (backend: `express`, `better-sqlite3`, `@anthropic-ai/sdk`, `@mozilla/readability`,
`jsdom`, `dompurify`; frontend: Next.js, React, Tailwind, TanStack Query, zustand, lucide-react, `pdfjs-dist`, `qrcode`,
`@nervosnetwork/fiber-js` 0.10.1 (the Fiber node that runs in the browser on /wallet), `@ckb-ccc/core` and
`@ckb-ccc/connector-react` (CKB address/balance and the wallet connector on /wallet/fund))
and the fnn v0.10.1 / ckb-cli v2.0.0 release binaries are third-party software, used as released.
