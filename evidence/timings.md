# Timings: what a person waits for

Measured on 2026-12-15 against the hosted site (https://51-21-195-212.sslip.io, AWS
eu-north-1), from headless Chrome on a Mac over home internet. Raw outputs are in
`evidence/timings/` and the scripts that produced them are in `scripts/timing/`. All times are
wall-clock, from the click to the result shown on screen, unless stated otherwise.

## Summary

| What | Time | Raw record |
|---|---|---|
| The Fiber payment behind each answer (paymaster → AI service) | **118 ms** median over the last 50 answers (159 settled on the hosted site); 108 ms median, p95 251 ms in a 20-payment burst | `/api/status` at 17:06 UTC; `evidence/latency.md` |
| Buy 10 answers from the browser wallet's own channel | **1.3 s**, **1.4 s** (1.8 s in the earlier run) | `timings/wallet-open-buy-sendback.txt`, `timings/wallet-hold-10min.txt`, `evidence/browser-wallet.md` |
| Send 5 answers back into the browser wallet | **0.8 s** | `timings/wallet-open-buy-sendback.txt` |
| An outside Fiber node pays for 30 answers | **753 ms** | `evidence/outside-node.md` |
| An outside Fiber node cashes out 10 answers | **1.3 s** | `evidence/outside-node.md` |
| Browser wallet, first visit: Create → node up → connected to Araknet's node | **9.0 s**, **12.2 s** (before the speed-up: 11.4 s, 10.7 s) | `timings/wallet-connect.jsonl` |
| Browser wallet, return visit, no channel: reload → connected | **7.2 s**, **6.5 s** (before: 8.3 s, 8.3 s) | `timings/wallet-connect.jsonl` |
| Browser wallet, return visit with a channel open: navigate → connected and ready to buy | **9.6 s** | `timings/wallet-hold-10min.txt` |
| Open a channel, once per wallet: click → ready | **89 s**, **105 s** | `timings/wallet-open-trace.txt`, `timings/wallet-open-buy-sendback.txt` |
| Close a channel: click → page back to "Ready to open a channel" | **15 s**, **41 s** | `timings/wallet-open-trace.txt`, `timings/wallet-hold-10min.txt` |
| A channel held open 10 minutes | 20 checks, **0** disconnects, **0** Reconnect prompts | `timings/wallet-hold-10min.txt` |
| A link or PDF in the side panel (reader API call) | **0.7–4.3 s** | `timings/reader-live.txt` |

The step a consumer repeats, paying for an answer, takes milliseconds. Opening a channel happens
once per wallet and is bounded by CKB block times and Fiber's confirmation wait (below). After
that the channel is reused, and a return visit only reconnects.

## Where the channel-opening time goes

Two openings on the hosted site, lined up against CKB testnet block timestamps
(`timings/ckb-block-times.txt`) and the nodes' own logs. Click times are derived from the ready
time minus the measured duration, so they are within about 2 s.

| Stage | Channel `0xe68d8027…26bc` (17:02 UTC) | Channel `0x7cdc5204…a588` (15:58 UTC) |
|---|---|---|
| The two nodes agree on the channel, then build and sign the funding transaction | ~26 s (fiber-js logs the transaction going to the pool at +26.4 s) | not logged |
| CKB puts it in a block (proposed, then committed two blocks later) | ~28 s: committed at +54 s in block 23397287 | committed at +49 s in block 23396792 |
| Fiber waits for more blocks before calling the channel ready | ~32 s (6 blocks) | ~56 s (5 blocks, slower blocks) |
| **Click → ready** | **89 s** (86.5 s in the page's node) | **105 s** |

- **The first stage** is Fiber's own process: both nodes add their inputs (Araknet adds its
  100 CKB reserve), then they exchange signatures, with calls to the public CKB RPC in between.
  Some of it may be tunable. This has not been measured yet.
- **The second and third stages** are CKB block production and Fiber's fixed confirmation
  wait. No fnn 0.10.1 setting changes them. Its only chain-timing option,
  `--ckb-tx-tracing-polling-interval-ms` (default 4000), sets how often a node checks the chain.

## Browser wallet: connecting, before and after the speed-up

Commit `0b6bb33` made three changes. The wallet's node dials Araknet's node during startup
instead of the public bootnodes. fiber-js (7.9 MB compressed) starts downloading when the person
points at the wallet link. And the page checks its node every second until it is connected.

Each run used a fresh profile, so fiber-js was downloaded every time. The link-hover head start
doesn't apply, because the script opens `/wallet` directly.

| Measured | Code | Page ready | Create → node up | Create → connected | Reload → connected |
|---|---|---|---|---|---|
| ~16:20 UTC | `6039646`, hosted (before) | 2.42 s | 5.73 s | 11.38 s | 8.27 s |
| ~16:20 UTC | `6039646`, hosted (before) | 1.54 s | 5.22 s | 10.72 s | 8.26 s |
| ~16:53 UTC | `0f86848`, hosted (after) | 1.13 s | 5.21 s | 9.01 s | 7.19 s |
| ~16:53 UTC | `0f86848`, hosted (after) | 1.67 s | 8.72 s | 12.22 s | 6.45 s |
| ~16:20 UTC | `0b6bb33`, local build on this Mac | 0.18 s | 4.27 s | 8.10 s | 7.30 s |
| ~16:20 UTC | `0b6bb33`, local build on this Mac | 0.17 s | 4.46 s | 7.81 s | 6.11 s |

- **From node up to connected:** 5.7 s and 5.5 s before, 3.8 s and 3.5 s after.
- **Starting the node itself** (the WebAssembly node opening its store) varies from 5.2 to
  8.7 s and is not changed by this work.

## Holding a channel open

This checks the fix in `6039646` for the stall first seen in Safari: the page stopped checking
its own node, so a channel looked stuck while it opened.
- The wallet reopened with its channel and connected in 9.6 s.
- It stayed open for 10 minutes, checked every 30 s: never "connecting", and no Reconnect
  offered.
- It then bought 10 answers in 1.4 s and closed cooperatively.

The first attempt was the soak run at 15:58 UTC, and it was cut short. Another test script
attached to the same browser by mistake and navigated its page away. So the hold was rerun at
16:52 UTC with the same wallet and channel.

The soak run's raw output also reflects a reused, already-funded profile. Its "funded … 1 s
after asking" and "node in 0.0 s" lines are not fresh timings.

## Side panel

- **Reader API** (`timings/reader-live.txt`): 18 real links. Pages and PDFs came back in
  0.7–4.3 s. Six sites refused Araknet's server (403 or 401), and four of those also forbid
  being shown inside other apps.
- **What the panel showed** (`timings/side-panel-live.jsonl`), for each link clicked in a chat
  answer:
  - live sites in a frame;
  - YouTube in its own player;
  - a picture and an MP4 straight from the site;
  - a PDF in Araknet's viewer;
  - Reader for sites that refuse framing.
- **Fallbacks:**
  - A live site that never answered was replaced by Reader after 8 s.
  - Sites that refuse both the reader and framing (NYT, Reddit) show "Open in a new tab".

## Method notes

- Headless Chrome on macOS. These runs did not include Safari or a phone.
- Home internet to Stockholm. People closer to the server or on slower networks will see
  different page and download times. Payment and chain times do not depend on the viewer's
  network.
- Everything is on CKB testnet. Test wallets were funded from our own testnet wallet.
