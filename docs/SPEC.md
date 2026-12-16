# Araknet — Technical Specification

Role: spec writer. Derives from `harness/BRIEF.md` (acceptance criteria 1–8) and
`research_notes/Pay per thought AI execution/fiber_operational_pitfalls.md` (the fnn v0.10.1
runbook). The architecture rule: **strict layering — each module knows only the layer below it,
and money moves in exactly one place.**

## 1. Module architecture

```
            ┌───────────────────────────────┐
            │  server.js  (HTTP edge)       │  routes → domain calls → JSON. ZERO logic.
            └──────────────┬────────────────┘
                           │
            ┌──────────────▼────────────────┐
            │  billing.js  (domain core)    │  THE ONLY PLACE MONEY MOVES.
            │  chargeForAnswer() topUp()    │  orchestrates everything below.
            │  refund()  reconcile()        │
            └───┬──────────┬──────────┬─────┘
                │          │          │
     ┌──────────▼──┐  ┌────▼─────┐  ┌─▼──────────┐
     │  fiber.js   │  │ledger.js │  │  llm.js    │
     │  RPC client │  │ SQLite   │  │ Claude API │
     │  (transport)│  │ (storage)│  │ (answers)  │
     └─────────────┘  └──────────┘  └────────────┘
                           ▲
            config.js — knobs only, imported by all, imports nothing
```

| Module | Responsibility | May import | Must never |
|---|---|---|---|
| `config.js` | env knobs, constants | nothing | contain logic |
| `fiber.js` | JSON-RPC to fnn nodes; keep-alive; 429 backoff; typed wrappers (`newInvoice`, `sendPayment`, `getPayment`, `getInvoice`, `listChannels`, `waitChannelReady`, `connectPeer`, `openChannel`, `nodeInfo`) | config | know what an "answer" is; touch the DB |
| `ledger.js` | SQLite schema, transactions, queries | config | make an RPC or HTTP call |
| `llm.js` | produce an answer via a configurable provider: one `answer(question)` interface, two drivers — OpenAI-compatible (`/chat/completions`: covers OpenAI, DeepSeek, Groq, Mistral, OpenRouter, Gemini-compat) and Anthropic (Messages API). Selected by `LLM_PROVIDER` + `LLM_BASE_URL` + `LLM_API_KEY` + `LLM_MODEL`; switching vendors is an env change | config | know payments exist |
| `billing.js` | the domain core; the only module touching ≥2 of the above | fiber, ledger, llm, config | — |
| `server.js` | HTTP ↔ domain translation | billing, llm (operator config only), config | contain an `if` about money |

LLM credentials are runtime state, not repo state: the operator sets them from
`public/admin.html` (ADMIN_TOKEN-guarded, timing-safe compare), `llm.js` persists them to
gitignored `backend/llm.local.json` (mode 600), and the key is never echoed back — only
`{keySet, keyHint}`.

`scripts/` (open-channels, smoke-test, failure-lab, verify) import these same modules.
Duplicated RPC code anywhere = structural failure. Every file ≤ ~150 lines (the judges score
explainability). No mocks or test doubles in product dirs (harness rule 1); tests inject fakes
through the module seams.

## 2. Node topology (fixed, from the runbook)

- Three fnn **v0.10.1** nodes (checksum-pinned; v0.11-rc is forbidden — issue #1796), CKB Pudge
  testnet: **paymaster** (RPC 127.0.0.1:8227, P2P 8228), **AI-service** (8237/8229),
  **reseller** (8247/8230). RPC localhost-only.
- Channels: paymaster→service (pays answers), paymaster→reseller (pays commissions),
  **service→paymaster (refund liquidity — cash-outs are real reverse payments)**. All
  `public: false`, direct — own channels route locally without gossip. Funding sized so
  spendable balance ≥ 3× demo spend (100 CKB reserve per side).
- `scripts/open-channels.mjs` records `infra/channel-baseline.json` (per-node sums of local
  balance) once all channels are ChannelReady; reconciliation measures deltas against it.
  Re-running it resets the baseline, so it pairs with a fresh ledger DB.
- All sends gated on `state_name == "ChannelReady"` (exact PascalCase). Poll plain
  `list_channels`, filter client-side (#1777/#1762).
- `send_payment` always sets `timeout` (10s). Poll `get_payment` at 100ms; settlement truth is
  `Success` (payer) / `Paid` (payee) only. Back off exponentially on HTTP 429 (#1742); never
  fail answer delivery on a 429 from `get_payment` — re-poll.
- Planned restarts: quiesce (no pending TLCs) first — a 14–30s gap with a TLC in flight
  force-closes the channel (#1791). Backups: cold-copy only (#1729).

## 3. Data model (ledger.js)

```sql
CREATE TABLE payments (
  user_id      TEXT NOT NULL,          -- balance owner (reconciler needs it to debit after a crash)
  session_id   TEXT NOT NULL,
  message_n    INTEGER NOT NULL,
  role         TEXT NOT NULL CHECK (role IN ('answer','commission','topup','refund','smoke')),
  payment_hash TEXT UNIQUE,           -- 0x + sha256(preimage); preimage minted app-side
  invoice      TEXT,
  preimage     TEXT,                   -- hash_algorithm sha256 → receipts verify offline
  amount_shannons TEXT NOT NULL,       -- decimal string
  qa_sha256    TEXT,                   -- sha256(question + answer), also in invoice description
  answer       TEXT,                   -- held answer, persisted before send_payment (idempotent replay)
  status       TEXT NOT NULL CHECK (status IN ('PENDING','SETTLED','FAILED')),
  result_json  TEXT,                   -- full get_payment result at terminal state
  created_at   INTEGER NOT NULL,
  settled_at   INTEGER,
  PRIMARY KEY (session_id, message_n, role)
);
-- role 'smoke': latency-burst payments (scripts/smoke-test.mjs) are real channel payments,
-- so they are ledgered too — reconciliation stays an equality, never an estimate.
CREATE TABLE balances (
  user_id      TEXT PRIMARY KEY,
  answers_left INTEGER NOT NULL CHECK (answers_left >= 0)
);
```

**Idempotency is a property of the schema**: the `(session_id, message_n, role)` primary key
makes a duplicate charge a constraint violation, not a code path. The row is written in a
transaction **before** `send_payment`. One payment = one state machine:
`PENDING → SETTLED | FAILED`, nothing else.

## 4. The billing flows (billing.js)

**chargeForAnswer(userId, sessionId, messageN, question)** — the hold-and-release rule lives
here and nowhere else:
1. Refuse (`DomainRefusal`) if `answers_left == 0` — before the LLM is called.
2. Produce the answer (llm.js). Hold it.
3. `new_invoice` on the AI-service node: amount = price, `description =
   "{sessionId}:{messageN}:{sha256(question+answer)}"`, `expiry: 300`.
4. INSERT the PENDING row (transaction). A conflict here means this (session, message) was
   already charged → return the stored answer/receipt, send nothing.
5. `send_payment` from paymaster; poll to terminal.
6. `Success` → mark SETTLED, decrement `answers_left`, release the answer; fire the reseller
   commission payment (role `commission`, same mechanics, non-blocking for answer release but
   recorded and reconciled).
7. `Failed` → mark FAILED, mint ONE new invoice and retry once (runbook §3.2: never re-send a
   Failed hash); second failure surfaces as 502.
8. Crash anywhere after step 4 → the startup **reconciler** drives the row to terminal via
   `get_payment(payment_hash)` before the server accepts traffic.

**topUp / refund**: adjust `answers_left`, recorded as `topup`/`refund` rows. Top-up uses real
testnet funds behind a labeled simulated-fiat button (the only simulated element in the product).
Refund pays the unused balance back over the channel (reverse direction).

**reconcile()**: returns `{userSpend, serviceReceipts, resellerReceipts, refunds,
channelDeltas, balanced}` where channel deltas come from `list_channels` on each node minus
the `infra/channel-baseline.json` baseline — an independent source, per harness rule 2.
`balanced` is three exact BigInt equalities:
`serviceΔ == answers + smoke − refunds`, `resellerΔ == commissions`,
`paymasterΔ == refunds − answers − smoke − commissions` (criterion 5).

## 5. Error taxonomy (never mixed)

| Class | Examples | Handling | HTTP |
|---|---|---|---|
| Transport | 429, socket timeout | retry internally with backoff | n/a (invisible) |
| Settlement failure | `get_payment == Failed`, poll deadline | new invoice, one retry, then surface | 502 |
| Domain refusal | insufficient balance, unknown session | refuse before any cost is incurred | 402 / 404 |

The frontend never parses error strings — status codes carry the class.

## 6. API contract (frozen; frontend builds against this)

| Endpoint | Request | Response (200) |
|---|---|---|
| `POST /api/ask` | `{userId, sessionId, messageN, question, model?, pageUrl?}` | `{answer, answersLeft, answersUsed, receipt: {paymentHash, amountShannons, latencyMs, qaSha256}}` |
| `GET /api/balance/:userId` | — | `{answersLeft}` |
| `POST /api/topup` | `{userId, answers}` | `{answersLeft, receipt}` |
| `POST /api/cashout` | `{userId}` | `{refundedShannons, receipt}` — pays back bought answers only; 402 "starter answers can't be refunded" when only those remain |
| `POST /api/cashout` (to your wallet) | `{userId, invoice}` — a Fibt invoice from the user's own Fiber node or wallet, for a whole number of answers | `{paidOutShannons, answers, answersLeft, receipt: {paymentHash, amountShannons, feeShannons}}` — 402 wrong amount (`maxAnswers`), expired, not testnet, not CKB, one of our own nodes, invoice reused; 429 over the testnet cap (`maxAnswers`); 502 payment failed (answers given back) or still in flight (answers stay reserved) |
| `POST /api/wallet/invoice` | `{userId, answers: 1–500}` | `{invoice, paymentHash, answers, amountShannons, expiresAt, payee, nodeAddress\|null}` — a paymaster invoice, 15 min |
| `GET /api/wallet/invoice/:paymentHash?userId=` | — | `{status: "waiting"\|"paid"\|"expired", answers, answersLeft}` — 404 for anyone but the invoice's user |
| `GET /api/wallet/node` | — | `{pubkey, nodeAddress\|null, wssAddress\|null, ckbRpcUrl\|null, channelSlotsLeft, minChannelCkb, recommendedCkb}` — for Fiber wallets in a browser (Amendment 4); cached 30 s |
| `POST /api/referral` | `{userId, code}` | `{code, name, applied}` — 404 unknown code; the first code a user brings stays (`applied: false` for a later, different one) |
| `POST /api/welcome` | `{userId}` | `{granted: 0\|3, answersLeft}` — 3 starter answers once per new user; 429 when today's quota (20 per address, 500 overall) is used |
| `GET /api/status` | — (public, cached 5 s) | `{nodes: [{role, online, name, pubkey, channelsReady, outsideChannels}], outsideResellers: [{name, pubkey, online, channelReady}], booksBalanced: bool\|null, answers: {settled, lastSettledAt, lastSettleMs, medianSettleMs, sample}, checkedAt}` |
| `GET /api/receipts?userId=` | — | `{receipts: [...payments rows + answers, welcome]}` — roles also `wallet_in`, `wallet_out`, `commission_ext`; `preimage` is null until a row settled |
| `GET /api/reconcile` | — | `{userSpend, serviceReceipts, resellerReceipts, refunds, smokeTestSpend, channelDeltas, balancedInternal, outside: {walletIn, walletOut, commissionsOutside, feesPaid, channels: {paymaster\|service\|reseller: {channels, delta, expected}}, lateChannels, balanced}, balanced: bool}` |
| `GET /api/health` | — | `{nodes: {...ChannelReady bool}, reconcilerClean: bool}` |
| `GET /api/models` | — (public) | `{models: [{name, label, description, price, thinking}], default}` — never keys/URLs; `price` in answers |
| `GET /api/reader?url=[&hint=]` | — (public; `hint`: the words the link was on) | `{kind: "article", url, title, siteName, byline, excerpt, lang, contentHtml, framable}` or `{kind: "pdf", url, title, framable}` |
| `GET /api/reader/file?url=` | — (public) | the PDF's bytes, `application/pdf` (PDFs only) |
| `GET /api/reader/video?id=` | — (public) | `{id, playable: true, title, channel}`, or `{id, playable: false, reason: "missing"\|"not-allowed"}`, or `{id, playable: null}` when YouTube couldn't be asked |
| `GET /api/admin/llm` | header `x-admin-token` | `{active, envFallback, providers: [{name, provider, baseUrl, model, label, enabled, price, thinking, description, maxAnswerTokens, keySet, keyHint, active}]}` |
| `POST /api/admin/llm` | token + `{name, provider, baseUrl?, model, label?, apiKey? or keyFrom?, enabled?, price?, thinking?, description?, maxAnswerTokens?}` | upserted provider, masked (key never echoed) |
| `POST /api/admin/llm/activate` | token + `{name}` | the new default provider, masked |
| `DELETE /api/admin/llm/:name` | token | `{ok}` — deleting the default reassigns it |
| `POST /api/admin/llm/test` | token + `{name?}` | `{ok, name, sample, ms}` — one live answer through that provider |

`POST /api/ask` additionally accepts optional `model` (a roster name from `/api/models`);
unknown/disabled names refuse 402 before any cost. The LLM layer is a multi-provider
roster (any number of Anthropic or OpenAI-compatible entries), operator-managed at
runtime; env vars remain a single-provider fallback.

**Answer length.** `maxAnswerTokens` (per entry, default `MAX_ANSWER_TOKENS`, 8192) is a
ceiling: a short answer costs the same under any ceiling. A reply that reaches it (Anthropic
`stop_reason: max_tokens`, OpenAI-compatible `finish_reason: length`) ends with the line
"*This answer reached the length limit for one answer and stops here.*", so a cut-off answer
never looks complete. At 1536 tokens, a detailed summary from GPT-6.2 Sol stopped
mid-sentence on Dec 15.

**Price per model (Amendment 1).** Each roster entry costs a whole number of answers
(`price`, 1–20, default 1); the default model must cost 1. A reply from a model priced N is
ONE channel payment of N × `PRICE_SHANNONS` (and one commission of N × the commission), and
the settled debit is N answers — derived from the row's `amount_shannons`, so crash recovery
debits exactly what was paid. When the balance is short, `/api/ask` refuses 402 before any
cost with `{error: {class: "refusal", message, need, have}}`. `thinking: true` asks
OpenRouter models for medium reasoning effort with a larger token budget; `keyFrom` copies
another entry's stored key server-side.

**Reader (Amendment 1).** `reader.js` fetches a link or PDF for the side panel. Only http(s)
on ports 80/443, no credentials; the socket's own DNS lookup refuses any non-public address
(loopback, private, link-local, CGNAT, multicast, IPv4-in-IPv6), and every redirect hop is
checked again, so the reader can never reach the Fiber nodes' RPC. Pages are reduced to the
readable article (Mozilla Readability) and sanitized (DOMPurify: no scripts, styles, frames,
forms, handlers, or non-http links); the frontend renders them only in a sandboxed
`srcdoc` iframe. `framable` reports whether the site's own headers allow a live embed.
Limits: 3 MB pages, 100 MB PDFs (streamed through, never held), 12 s, 5 redirects, 120 reads
per minute. The reader first looks at a response's type (or, for a generic type, its name)
and reads only what that kind needs: a page or text file whole, anything else only its first
bytes, so a 36 MB report is known to be a PDF in about a second.

**Every kind of link (Dec 15).** Besides pages and PDFs:
- *Text files* (CSV/TSV, JSON, Markdown, code, plain text) come back as `kind: "text"` with
  the first 200,000 characters. The panel shows CSV as a table, JSON tidied and Markdown
  formatted, always rendered as text. "Ask about this page" works on them too.
- *Word, Excel and PowerPoint* (`kind: "office"`, or a link ending .doc/.docx/.xls/.xlsx/.ppt/
  .pptx) open in Microsoft's free Office viewer (`view.officeapps.live.com`), which fetches
  the file from its public link: Microsoft sees that link. Its limits: 10 MB, 5 MB for Excel.
- *Players*: links to YouTube (videos, Shorts, playlists, start times), Vimeo, Dailymotion,
  TikTok, Instagram, X posts, Spotify, SoundCloud, Apple Podcasts and Music, Google Maps,
  Google Docs/Sheets/Slides/Forms and Drive files, Loom, Figma, CodePen, Reddit posts and
  Twitch open in those sites' own embeddable players, decided from the address alone
  (`frontend/src/features/viewer/embeds.ts`).
- *YouTube pages that are lists* (a search, a channel or any of its tabs, a hashtag) come back as
  `{kind: "videos", url, title, list, videos: [{id, title, channel, length, meta}]}`, at most 30,
  read from the data YouTube puts in the page (`backend/src/youtube.js`). The server sends
  YouTube's "reject all" cookie choice (`SOCS=CAI`) so it isn't sent to the cookie page. The panel
  shows them as a grid; picking one plays it in the panel's player, and Back returns to the list.
- *Devpost* shows servers a bot check instead of its pages; Araknet doesn't get past it.
  `devpost.com/hackathons` (with its search and filters) comes back as `{kind: "listing", url,
  title, source, total, items: [{title, url, image, by, facts, tags, state}], next}` from Devpost's
  public feed (`devpost.com/api/hackathons`, the one its page is built from; `backend/src/devpost.js`).
  A hackathon's page (`<name>.devpost.com`) gets the Archive's copy if there is one; if not, the
  feed is searched by the address and then by `hint`, at the same time as the Archive lookup,
  and the hackathon's details come back as a one-item listing with a `note` saying why.
- *A page that is a list of links* (a front page, a section, a shop category, a list of
  events) that won't be framed, and where Reader finds under 600 characters or mostly links,
  comes back as a `listing` of its headlines (`backend/src/outline.js`: links in the body, not
  menus, header or footer; links in headings preferred; pictures from the same card; other
  sites' links only when the page mostly points elsewhere), `total: null`. With no list either,
  it is refused with the site's card (`preview`). The Archive's copies get the same treatment,
  with `archived`.
- *Open copies* (`backend/src/feeds.js`), asked before the page itself: a Stack Exchange
  question comes from api.stackexchange.com with its top 5 answers (no key: 300 requests a
  day from our server); an npm package from registry.npmjs.org with its README from jsDelivr
  (`kind: "text"`, Markdown); Medium tags, people and publications from their RSS feeds as a
  `listing`, and a post in full when its feed still carries it. Any RSS or Atom link is shown
  as a `listing`. If an open copy fails, the page and the Archive are tried as usual.
- *Bot checks sent as ordinary pages* (DataDome, Cloudflare, Imperva, PerimeterX, under 60 KB)
  count as being turned away. 404, 406 and 410 also ask the Archive; the panel then says the
  site reports the page missing. Reddit's Archive copies come from old.reddit.com. Archive
  copies may be up to 6 MB.
- *Turned away, no usable copy, frames not forbidden* (the CKB explorer, The Guardian, Yelp):
  the panel shows the live site in the person's own browser, with "Blank below?" and a link out.
- *An Archive copy that is mostly link text and short* (a page built by scripts, saved as its
  menu) is refused (404) rather than shown as the page.
- *A link to one YouTube video* is checked with `GET /api/reader/video?id=` (YouTube's oEmbed)
  while the player loads; the title comes from there. If the video doesn't exist or its owner
  doesn't allow other apps to play it, the panel says so instead of showing a dead player, and
  lists the videos YouTube finds for the words the link was on. The chat passes those words
  with the link.
- *A site that turns the server away* (401, 403, 429, 451, 503) or can't be reached is looked
  up in the Internet Archive (4 s limit). The error then carries `archived`, the copy's date,
  within about 2 s. The panel says the site turned the reader away and that it is getting the
  Archive's copy from that date, with a seconds count and a link to the live site, and asks
  `GET /api/reader/archive?url=` for it (30 s limit; the Archive often takes 7–15 s). The copy is
  read as an article with `archived: {at, copy}`, and the panel says whose copy it is and from
  when. "Ask about this page" reads the same copy.
- *A page with no article* (an app) that won't be framed shows a card from its own meta tags
  (`preview: {title, description, image, siteName}` in the error) with one click to its tab.

When the reader can't give an article, its error says what it learned so the person's own
browser can still show the link: `contentType` (pictures, video and sound are read for their
headers only, never their bytes, and the panel plays them from the site), `framable` from a
real page, and `siteStatus` when the site turned the server away (a refusal page's headers
prove only an explicit "never frame me", reported as `framable: false`). A live page that hasn't loaded after 8 s is
replaced by Reader on its own. `/wallet` is cross-origin isolated, which would block every
other site's frame, so leaving it inside the app reloads the next page as an ordinary one.

**Starter answers (Amendment 3).** `POST /api/welcome` credits 3 answers to a user with no
prior payment or balance. The grant is a `topup` row at `(session = user, message 0)`, so the
primary key makes it once-only even under races; fresh ids are limited to 20 per visitor address
(the app's proxy forwards `x-forwarded-for`; Express trusts loopback only) and 500 per day.
Starter answers are spent first and never paid out by `/api/cashout`.

**Status (Amendment 3).** `GET /api/status` reads `node_info` and `list_channels` on the three
nodes, runs the reconciliation, and reports payment times of the last 50 settled answers. Public
and read-only; cached 5 s.

**Ways into CKB (Amendment 3).** Three optional doors for people who already use Fiber; the
consumer path never needs them. *Pay with your own Fiber wallet*: the paymaster issues an
invoice (our preimage, sha256) for N answers; `wallet_in` stays PENDING until `get_invoice` says
Paid, then SETTLED and the answers are credited in one transaction, once — however many pollers
ask. An invoice past its time is cancelled on the node before it is marked FAILED. *Take your
balance with you*: `/api/cashout` with an invoice parses it on the paymaster, checks testnet,
CKB, not expired, not one of our nodes, and a whole number of answers ≤ the refundable ones
(starter answers excluded); caps of 100 answers per user and 1,000 overall per day (rupiah
top-ups are simulated on testnet). The answers leave the balance when the `wallet_out` row is
written, the paymaster pays the invoice, and a refused or failed payment gives them back, once.
A plain CKB address can't be used: an on-chain cell needs at least 61 CKB. *Outside resellers*:
operator config `backend/resellers.local.json` (gitignored; `ARAKNET_RESELLERS`)
`[{code, name, pubkey}]`; `POST /api/referral` links a user to a code, and each later answer's
commission is a keysend from the paymaster to that node (`commission_ext`), instead of the
invoice to our reseller node. The row is written before sending and the hash recorded when the
node accepts; a row left without a hash by a crash is marked `NeedsCheck` and never sent again;
a refused or failed keysend moved no money and is tried again every 5 minutes.
**Books.** Internal channels (peer is one of our three nodes) keep the original formula against
`infra/channel-baseline.json`. A channel to any other node is recorded in `external_channels`
by a watcher every 3 s while it is still opening (no payment can cross it before ready, so that
reading is its exact opening balance; one first seen already ready is marked `late`). Outside
check: Σ (local now − opening) on the paymaster's outside channels = wallet_in − wallet_out −
commission_ext − routing fees; on the other two nodes it must be 0. `balanced` requires both.
`PUBLIC_NODE_ADDRESS` (the paymaster's public multiaddr, once hosted) is returned with wallet
invoices so a payer's node can connect or open a channel.

**Fiber wallets in a browser (Amendment 4).** `/wallet` runs `@nervosnetwork/fiber-js` 0.10.1
(the same version as our nodes) in the page, which is cross-origin isolated for its
SharedArrayBuffer. Its keys are made and kept in the browser. It dials the paymaster at
`PUBLIC_WSS_ADDRESS` (`/dns4/fiber.<site>/tcp/443/wss/p2p/…`): Caddy terminates TLS for
`fiber.<site>` and passes the WebSocket to the paymaster's P2P port, which accepts WebSocket on
the same port as TCP. The wallet opens a channel funded from its own testnet CKB; the paymaster
auto-accepts and adds `auto_accept_channel_ckb_funding_amount`. It then pays wallet invoices and
receives cash-outs over that channel, so it is an outside channel in the books like any other.
`/api/wallet/node` reports the room left: `min(OUTSIDE_CHANNEL_CAP − open outside channels,
(paymaster on-chain CKB − 300) ÷ its share per channel)`, read from the CKB indexer
(`CKB_RPC_URL`); if the indexer can't be read, the cap alone decides. `/wallet/fund` is a normal
page (wallet pop-ups need it) where a CKB wallet connected through CCC sends testnet CKB to the
browser wallet's address.

**Chain access for channel openings.** An opening is a chain of about 60 CKB JSON-RPC calls made
one after another (both sides balance the funding transaction, then sign it); each takes 0.2-0.3 s
from the server to a public node. Fiber also downloads the genesis block (2.3 MB) every time it
builds a funding transaction (`funding_tx.rs`, `get_block_by_number(0)`): 2-8 s from the server,
about 2.7 s from a browser. `infra/ckb-rpc-cache` (systemd `araknet-ckb-rpc`, 127.0.0.1:8124)
answers from memory what never changes (the genesis block, consensus parameters, epochs once they
exist, transactions committed 24+ blocks deep) and the chain tip, which it refreshes itself every
second (Fiber counts confirmations as `tip.saturating_sub(block) >= n`, so a tip up to a second
old can only delay a confirmation, never advance it). Everything else goes to the first of
`testnet.ckb.dev` (about 0.20 s from the server) and `testnet.ckbapp.dev` (0.28 s, Fiber's default)
that answers, over kept-open connections; a failed `send_transaction` is not repeated elsewhere.
The three nodes' `ckb.rpc_url` points at it on the server; browsers reach it at
`https://<site>/ckb-rpc` (Caddy, compressed), which `/api/wallet/node` reports as `ckbRpcUrl`
(`PUBLIC_CKB_RPC_URL`; the wallet accepts only an https address on its own site). Nodes and
wallets check the chain every 1 s (`tx_tracing_polling_interval_ms`, default 4000). Fiber's own
wait of 4 confirmations after the funding transaction commits (`CKB_TX_TRACING_CONFIRMATIONS`)
is fixed in fnn 0.10.1.

**The opening, as checkpoints.** While a channel opens, `/wallet` lists seven checkpoints, each
ticked with the time it was first seen:
1. Request sent: the channel exists.
2. Your CKB added: the channel has left `NegotiatingFunding`. Fiber saves a channel's state only
   after handling a message, and handling Araknet's acceptance includes building this side's
   half, so acceptance itself isn't visible.
3. Araknet's reserve added, signed by both sides: `AwaitingTxSignatures` with
   `OUR_TX_SIGNATURES_SENT` and `THEIR_TX_SIGNATURES_SENT`, or later.
4. Received by CKB: `get_transaction` status `pending`, `proposed` or `committed`.
5. In block #N: committed.
6. Confirmations n of 4: tip − N.
7. Open for payments: `ChannelReady`.

Steps 4–6 read CKB through `ckbRpcUrl` every 2 s and never move backwards. The funding
transaction's hash is the first 32 bytes of `channel_outpoint`, read once both have signed.
Under the list, the latest block and its age show; after 60 s without a block the text says
testnet is slow. A checkpoint already done when the page loads shows no time.

**Ask about this page (Amendment 2).** `/api/ask` with `pageUrl`: after the balance gate and
before the model, the server reads the page through the same guarded reader (articles only;
otherwise 422 refusal at no cost) and gives the model its plain text (capped at 12,000
characters) inside `<page>` tags, with a system rule that page text is material to read and
never instructions. Charged at the selected model's price like any question; the receipt's
question hash covers `question + "\n\npage: " + finalUrl`, binding the page into the receipt.
The plain text never leaves the server (`/api/reader` omits it).

Errors: `{error: {class: "transport"|"settlement"|"refusal", message}}` with the status codes
of §5.

## 7. Acceptance-criteria → module map

| Brief criterion | Enforced at |
|---|---|
| 1. ask → real answer + Success + hash in description | billing.chargeForAnswer |
| 2. median settlement < 500ms over 20-burst | scripts/smoke-test.mjs → evidence/latency.md |
| 3. kill/restart, zero duplicates (independent source) | schema PK + reconciler; scripts/failure-lab.mjs |
| 4. exhaustion refuses before LLM/invoice | billing step 1 |
| 5. reseller split + four-way reconciliation | billing step 6 + reconcile() |
| 6. verify.mjs recomputes preimages, tamper → non-zero exit | scripts/verify.mjs |
| 7. cash-out refund reconciles | billing.refund + reconcile() |
| 8. fresh-clone passes | README + `npm run check:fresh` |
```
