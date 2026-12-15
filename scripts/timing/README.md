# Timing scripts

The scripts behind `evidence/timings.md`. Each one drives a headless Chrome over the DevTools
protocol against the hosted site (or a local build). Start Chrome first, with its own profile
and a free port:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new \
  --remote-debugging-port=9555 --user-data-dir=/tmp/araknet-timing --no-first-run about:blank &
```

| Script | Measures | Needs |
|---|---|---|
| `wallet-connect.mjs <site> <port>` | `/wallet` first visit: Create → node up → connected; return visit: reload → connected | a fresh profile |
| `wallet-open-trace.mjs <site> <port> <log>` | one channel opening, stage by stage, with fiber-js's own log; closes it after | a profile whose wallet holds ≥ 165 testnet CKB |
| `wallet-hold.mjs <site> <port> [min]` | reconnect with a channel open, a 10-minute hold (checked every 30 s), a buy, the close | a profile whose wallet has a channel open |
| `side-panel.mjs <site> <port> <dir>` | what the side panel shows for pages, PDFs, video, pictures and refusing sites | Chrome started with `--disable-features=IsolateOrigins,site-per-process` |
| `python3 reader-survey.py <site>` | the reader API's answer and time for 18 real links | nothing |

The full buy / send-back / close run, with screenshots, is `scripts/browser-wallet-live.mjs`.
