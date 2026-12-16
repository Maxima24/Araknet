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
| Open a channel, once per wallet: click → ready on the page | **61.7–85.7 s**, median 78.3 s, in the seven runs after all the changes below; 62–117 s over all thirteen traced runs (before: 83 s, 89 s, 105 s) | `timings/wallet-open-runs.txt` |
| …of which: click → funding transaction signed by both sides and sent to CKB | **10.1–13.5 s** (before: 18.7–26.4 s) | `timings/wallet-open-runs.txt`, `timings/ckb-rpc-calls.txt` |
| …of which: sent → CKB 4 blocks past the block it is in (the rest is chain time) | **38–86 s**, median 62 s (11 runs) | `timings/wallet-open-chain.txt` |
| …and: the node knows the channel is ready → the page shows it | **0.2–1.9 s** (before: 1.2–3.6 s) | `timings/wallet-open-runs.txt` |
| Close a channel: click → page back to "Ready to open a channel" | **13–66 s**, median 28 s, over the twelve closes after runs 2–13 (earlier: 15 s, 41 s) | `timings/wallet-open-runs.txt`, `timings/wallet-open-trace.txt`, `timings/wallet-hold-10min.txt` |
| A channel held open 10 minutes | 20 checks, **0** disconnects, **0** Reconnect prompts | `timings/wallet-hold-10min.txt` |
| A link or PDF in the side panel (reader API call) | **0.7–4.3 s** | `timings/reader-live.txt` |
| Links that open inside the side panel (39 kinds: sites, PDFs, Office files, CSV/JSON, videos, posts, maps) | **38 of 39** (was 24); the 39th, a web app, gets a card with one click to its tab | `timings/side-panel-probe-after.txt` |
| A YouTube search, channel or hashtag link in the side panel, as a list of videos | **0.5–1.0 s** (8 links, all listed); a link to one video checked in **0.48–0.50 s** | `timings/youtube-live.txt` |
| The demo video's two prompts, one run each (Claude Sonnet CV rewrite; Claude Haiku video search) | **4.0 s** and **2.0 s**, payment included | `timings/demo-prompts.txt` |
| 113 popular sites in the side panel (news, Indonesian sites, developer, crypto, shops, travel, jobs, learning, social, hackathons) | Real content for **89 of 113** (was 68); near-empty pages **0** (was 20); dead ends **9** (was 21) | `timings/site-survey.txt`, `timings/site-survey-after.txt` |
| Devpost in the side panel: the hackathon list, from Devpost's public feed | **0.6–0.9 s** (4 lists); a hackathon page with no Archive copy shows its details in **3.4–4.3 s** (4 of 4) | `timings/devpost-live.txt` |
| A site that turns Araknet's reader away (Medium, StackOverflow, NYT, Reddit) | **0.9–2.6 s** to say so and name the Internet Archive copy's date, **9–12 s** to show the copy | `timings/side-panel-probe-after.txt` |
| A long answer: the model writes it (1,493 words from GPT-6.2 Sol, before the payment) | **37.9 s**, complete; before the length fix the same question stopped mid-sentence | `timings/long-answer-gpt-sol.txt` |

The step a consumer repeats, paying for an answer, takes milliseconds. Opening a channel happens
once per wallet. Most of it is seven CKB blocks: CKB's propose-then-commit and Fiber's fixed wait
of 4 confirmations (below). The page ticks off each checkpoint as it happens. After that the
channel is reused, and a return visit only reconnects.

## Where the channel-opening time goes

Thirteen openings from the browser wallet on the hosted site between 17:24 and 19:41 UTC. Each was
traced four ways: from the page, from the page node's own log, from the CKB RPC cache's call list,
and against CKB block timestamps. The records are `timings/wallet-open-runs.txt`,
`timings/ckb-rpc-calls.txt` and `timings/wallet-open-chain.txt`, and run 13's whole fiber-js log
is `timings/wallet-open-run13-fiber-js.log`. An opening has two parts:

1. **Building and signing the funding transaction.** Both nodes add their inputs (Araknet adds its
   100 CKB reserve), then both sign. This takes about 60 chain calls, made one after another.
2. **CKB and Fiber's wait.** CKB proposes the transaction in the next block and commits it 2
   blocks later, the fastest CKB allows. Fiber calls the channel ready once the chain is 4 blocks
   past that block (`CKB_TX_TRACING_CONFIRMATIONS`, fixed in fnn 0.10.1). That is seven blocks.
   Testnet averaged 7.9 s per block, with wide swings. Every one of the thirteen transactions
   was proposed in the next block and committed 2 blocks later.

| Runs (UTC) | What had changed | Click → funding tx signed and sent | Sent → 4 blocks past its block | Node ready → page shows it | Click → ready on the page |
|---|---|---|---|---|---|
| 1 (17:24) | nothing yet | 24.4 s | (send not logged; committed → +4 blocks: 36 s) | — | 82.9 s (in Araknet's node) |
| 2–4 (18:07–18:21) | the genesis block from memory; chain checked every 1 s | 26.4, 18.7, 19.9 s | run 3: 48 s, run 4: 86 s | 3.6, 1.2, 3.0 s | 74.3, 72.3, 117.5 s |
| 5–6 (18:32–18:35) | also fixed chain facts and the tip from memory; a faster public node | 11.2, 12.0 s | 86, 74 s | 2.9, 3.4 s | 106.3, 94.0 s |
| 7–10 (18:50–19:05) | also the page checks every second while a channel opens | 11.0, 10.6, 12.5, 13.5 s | 54, 68, 62, 60 s | 1.9, 0.2, 1.1, 0.3 s | 73.0, 85.7, 79.7, 78.3 s |
| 11–13 (19:15–19:41) | as 7–10, with the checkpoint panel | 12.6, 11.0, 10.1 s | 38, 62, 61 s | 0.6, 1.1, 0.8 s | 61.7, 81.9, 76.5 s |

- **What changed in the first part.** The paymaster and the browser read the chain through
  `infra/ckb-rpc-cache` on the server. Fiber downloads the 2.3 MB genesis block for every funding
  transaction (`funding_tx.rs`): 2–8 s from the server before. The cache answers it from memory,
  along with other facts that never change (consensus, epochs, transactions 24+ blocks deep) and
  the chain tip, which it refreshes every second. Everything else goes to `testnet.ckb.dev`, about
  0.19 s per call from the server, against 0.28 s for `testnet.ckbapp.dev`, Fiber's default.
  Araknet's half of the build went from 6.7–12.1 s to about 2 s, and the whole first part from
  18.7–26.4 s to 10.1–13.5 s.
- **What is left of the first part (runs 5–13, `ckb-rpc-calls.txt`).**
  - About 2 s for the browser to download and read the genesis block from the site.
  - About 0.2 s for every browser call to reach Stockholm and come back, even when the answer
    comes from memory.
  - About a dozen checks, on both sides, that each input is still unspent (`get_live_cell`).
    Those are not answered from memory: a stale "unspent" would put a spent coin into a funding
    transaction.
- **The second part did not change.** It is block production plus Fiber's fixed wait. Runs 4–6
  hit slow blocks: 64–69 s for the last 4 blocks in runs 4 and 5. Blocks reach the public nodes
  1–10 s after their timestamps (`timings/block-arrival.txt`). The cache adds about 0.6 s on
  average, since it refreshes the tip every second. Fiber counts confirmations as
  `tip.saturating_sub(block) >= 4` (`ckb/tx_tracing_actor.rs`), so an older tip can only delay a
  confirmation, never count one early.
- **Shortening it further would mean changing what "open" means.** Options:
  - Credit answers as soon as the funding transaction is signed. That is a product decision.
  - Wait for fewer confirmations. That needs a modified Fiber.
  - Run our own CKB node beside the paymaster. Calls would take about 1 ms, but syncing testnet
    (23.4 million blocks) is not possible before the deadline.

### The opening, as the person sees it

The opening panel ticks off seven checkpoints, each with the time it happened:
1. request sent to Araknet's node;
2. your CKB added to the funding transaction;
3. Araknet's reserve added, signed by both sides;
4. received by CKB testnet, with a link to the transaction;
5. in CKB block #N;
6. confirmations, 1 of 4 to 4 of 4;
7. open for payments.

The first three come from the node's channel state, the rest from CKB itself (`/ckb-rpc`, every
2 s). Underneath, the chain's latest block and its age keep moving. After a minute with no new
block, the panel says testnet is slow and that the channel carries on when the next block comes.
Run 13 ticked them at 0.3, 5.9, 10.2, 12.8 and 36.4 s, then confirmations at 43.6, 53.0 and
57.9 s, and was ready at 76.5 s.

The first version (runs 10–11) had "channel agreed" as its first step, and it ticked at 6.7–8.7 s
instead of at Araknet's acceptance, about 0.2 s. Fiber saves a channel's state only after it has
handled a message (`channel.rs`, the end of `handle`). Handling Araknet's acceptance includes
building the browser's half of the funding transaction, so acceptance never shows on its own.
The steps now match what Fiber reports.

![The opening panel while CKB confirms the funding transaction](timings/opening-checkpoints-confirming.png)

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
  - Sites that refuse both the reader and framing (NYT, Reddit) showed "Open in a new tab" until
    Dec 16; see below.
- **39 kinds of link, Dec 16** (`timings/side-panel-links.txt`, `scripts/timing/panel-probe.mjs`):
  - Before the change, 24 of 39 opened inside the panel (`timings/side-panel-probe-before.txt`).
  - After it, **38 of 39** do (`timings/side-panel-probe-after.txt`), and the last, a web app
    (app.uniswap.org), shows its own card with one click to its tab. None fail.
  - *Correction:* the probe scores players and Office files by the page's rule alone. Screenshots
    in a browser then showed Microsoft's viewer stayed blank until its frame allowed forms
    (commit 96fae4b). Word, Excel and PowerPoint render since then (`timings/side-panel-dec16/office/`),
    after a wait of 10–25 s that the panel now counts out loud.
  - New: players for TikTok, Instagram, X, Spotify, Vimeo, Maps and more; Word, Excel and
    PowerPoint files in Microsoft's free viewer; CSV as a table, JSON tidied, Markdown rendered;
    PDFs up to 100 MB streamed through (a 36 MB PDF opened in 0.9 s, where it used to fail after
    28 s).
  - A site that turns the reader away now says so in 0.9–2.6 s and names the date of the
    Internet Archive's copy, then shows that copy 9–12 s in, with a seconds count while it waits.
    Medium, StackOverflow, NYT, Reddit and (on this run) detik.com came this way. Before, they
    either sat on a loading bar for 10–14 s or failed.
  - Times depend on the site and the Archive; a site can answer directly one run and turn us
    away the next (detik.com did both on Dec 16).
  - Screenshots of each new view on the hosted site, from headless Chrome:
    `timings/side-panel-dec16/` (`scripts/timing/panel-shots.mjs`; what each showed is in
    `shots.jsonl` there). The wait for a refused site's Archive copy is in `waiting/`; Word,
    Excel and PowerPoint after the fix are in `office/`.
- **YouTube, Dec 16** (`timings/youtube-live.txt`, screenshots in `timings/side-panel-dec16/youtube/`
  from `scripts/timing/youtube-shots.mjs`):
  - Before: a YouTube search link said "Open in a new tab", and a channel link showed an empty
    page. A link to a video that doesn't exist (models sometimes write one) showed YouTube's
    "Video unavailable", whose only button opens YouTube in a new tab.
  - After: searches, channels and hashtags list their videos in 0.5–1.0 s (8 of 8 links). Picking
    one plays it in the panel, and Back returns to the list. In headless Chrome the picked video
    started on its own (the screenshot shows its captions running).
  - A video link is checked with YouTube in 0.48–0.50 s while the player loads. Two made-up ids
    were caught. For one, the panel said the video isn't on YouTube and listed 30 videos matching
    the link's words ("Fiber network explained").
  - Not covered: YouTube's own buttons inside its player ("Watch on YouTube", the title) still
    open YouTube in a new tab when clicked. Autoplay was seen in headless Chrome only; Safari may
    ask for a tap on play.
- **Devpost, Dec 16** (`timings/devpost-live.txt`, screenshots in `timings/side-panel-dec16/devpost/`
  from `scripts/timing/devpost-shots.mjs`):
  - Devpost shows servers a Cloudflare bot check ("Just a moment...", 403) instead of any page,
    including each hackathon's own site, and refuses to be framed. Araknet doesn't get past bot
    checks. Before, devpost.com/hackathons said it turned the reader away, then showed the
    Internet Archive's copy, which is only Devpost's menu: the list is built by scripts.
  - After: the list comes from Devpost's public feed, the one its own page is built from, in
    0.6–0.9 s, with its search and filters. 24 cards a page with dates, time left, prizes,
    organiser and themes; "Show more" opens the next 24.
  - Picking a hackathon opens its page in the panel. Codegeist showed the Archive's copy from
    Dec 9 (full text). A hackathon the Archive doesn't hold showed its details from the feed in
    3.4–4.3 s (4 of 4), found by the address or by the link's words. Before, it failed after
    about 10 s.
  - An Archive copy that is only a site's menu is no longer shown as the page, for any site.
- **113 popular sites, Dec 16** (`timings/site-survey-links.tsv`, `scripts/timing/site-survey.mjs`;
  before `timings/site-survey.txt`, after `timings/site-survey-after.txt`; screenshots in
  `timings/side-panel-dec16/across/`):
  - About 40 of the 113 show servers a bot check, as Devpost does: Cloudflare (about 22, e.g.
    Stack Overflow, npm, Quora, Etherscan, OpenSea, Product Hunt, Udemy, Investopedia), DataDome
    (NYT, WSJ, Reuters, Tripadvisor, Yelp, Expedia), Akamai (eBay), PerimeterX (Bloomberg),
    Vercel (the CKB explorer, CoinDesk). Araknet doesn't get past bot checks.
  - Another 20 the reader could fetch but got next to nothing from: front pages and sections
    (TechCrunch, Wired, Kompas, CNN Indonesia), shop categories, pages built by scripts.

    | What the panel shows | Before | After |
    |---|---|---|
    | The live site, an article, or a list | 46 | 59 |
    | The Internet Archive's copy (article or its headlines) | 22 | 30 |
    | Next to nothing | 20 | 0 |
    | The site's own card, one click to its tab | 4 | 12 |
    | The live site in the person's own browser, after the reader was turned away | 0 | 3 |
    | A dead end ("open in a new tab") | 21 | 9 |

  - What changed: a page that is a list of links shows its headlines, each opening in the panel
    (0.6–4.6 s); a page with no text and no list gets its card; Stack Exchange questions, npm
    packages and Medium come from those sites' own open copies; a bot check sent as an
    ordinary page, and 404/406/410, now ask the Archive; Reddit uses the Archive's copy of old
    Reddit; Archive copies up to 6 MB; a refused site that doesn't forbid frames shows live.
  - Stack Exchange's API answered in 0.4–0.8 s in 2 of 3 runs; in the third it didn't answer
    and the panel fell back to the Archive's copy (10 s). The Archive itself answered errors
    for NYT and Product Hunt in the last run; both opened in the run before. Sites change
    their answers between runs (Tribunnews refused us, then served us), so counts move by a
    few.
  - Still dead ends: Quora, Upwork, Britannica (no Archive copy, frames forbidden), Amazon (its
    Archive copy is only menus), FT (its copy is a 573-character stub), Forbes's crypto-prices
    app and Shopee (apps with no title or card), and the two Archive errors above. The Guardian
    and Yelp have asked the Archive to keep no copies; they show live in the panel instead.

## Method notes

- Headless Chrome on macOS. These runs did not include Safari or a phone.
- Home internet to Stockholm. People closer to the server or on slower networks will see
  different page and download times. Payment and chain times do not depend on the viewer's
  network.
- Everything is on CKB testnet. Test wallets were funded from our own testnet wallet.
