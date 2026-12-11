# Packager

Job: make the entry legible to a judge in 3 minutes.

- `README.md`: one-sentence pitch, why the sponsor's tech is load-bearing, a quickstart that works from a
  fresh clone, an architecture diagram, and `## Claims` where every line cites evidence.
- `docs/BUILT_DURING_EVENT.md`: what predates the event and what was built during it, with commit ranges.
- `evidence/links.json` (demo, video, repo, slides as the event requires) and `evidence/onchain.json`.
- Video from the scripted demo run; the human records the voiceover. Any required template is attested
  by the human. Then `npm run check:submit` and hand the human everything not PASS.
