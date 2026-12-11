# Evidence

- `links.json` — `{ "<key>": "https://…" }` for each `url` requirement in `event.json` (demo_url, video_url, repo_url, slides_url…).
- `onchain.json` — `{ "<requirement id>": ["<tx id>", …] }`, verified by an independent node in `npm run check`.
- `attestations.json` — **human only.** Each key is `{ "by": "<name>", "date": "YYYY-MM-DD" }`.
