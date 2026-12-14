# Araknet — Action Plan (Dec 11 → Dec 18, 2026)

Deadline: **Thu 18 Dec 23:59 UTC** (Sat 19 Dec 00:59 Lagos). No extensions. Submit hours early.
Gates are sequential; a gate that fails stops the line until fixed. Progress notes get appended
under each day by the builder.

## Gate 0 — unblock (HUMAN, today Dec 11)
- [ ] Approve `harness/BRIEF.md` (flip Status line, commit)
- [ ] Register on CKBoost; open the project-details quest (required scored fields — late = points lost)
- [ ] Decide: nodes on this Mac vs VPS · Anthropic API key available?
- [ ] Decide: teammate for Best Team prize / post-event VC support

## Gate 1 — spec lock (spec writer, Dec 11)
- [ ] `checks/product/` written from the brief's 8 acceptance criteria; `npm run checks:lock`
- [ ] Phase 0 environment check: fnn v0.10.1 binary for this platform, ckb-cli, Node, API key

## Gate 2 — payment core proven (builder, Dec 11–12)
- [ ] Faucet claims ×3 (first external act). infra/: node dirs, configs, keys (chmod 600)
- [ ] Boot 3 nodes; private direct channels paymaster→service, paymaster→reseller; ChannelReady
- [ ] `scripts/smoke-test.mjs`: invoice→pay→poll Success; 20-burst; double-pay attempt; measured
      latency → evidence/latency.md. **GO/NO-GO: median < 500ms, 0 failures**

## Gate 3 — billing engine proven (builder, Dec 12–13)
- [ ] ledger.js (schema = SPEC §3), billing.js (flows = SPEC §4), llm.js; config.js mock flags stripped
- [ ] Startup reconciler; reseller split; refund
- [ ] `scripts/failure-lab.mjs` passes: kill/restart zero duplicates (proven from node, not ledger),
      exhaustion refusal, reconciler recovery, quiesced restart drill

## Gate 4 — product complete (builder, Dec 13–15)
- [ ] server.js: 7 routes per SPEC §6; locked checks 1–7 pass
- [ ] frontend/: chat + answers-left + top-up + receipts + reconciliation panel (API contract is frozen)
- [ ] **FEATURE FREEZE end of Dec 14.** Cut lines in order: refund → reseller node → streaming.
      Never cut: failure lab, verify script, video, early submission.
- Parallel (human, ~1h/day): 72h validation — Telegram bot real-money test (target ≥5 payers),
  two-button pricing page, survey. Playbook: research_notes/Pay per thought AI execution/

## Gate 4b — Amendment 1 features (builder, Dec 13–14, inside the freeze)
Requested by the human on 2026-12-13; the human records Amendment 1 in harness/BRIEF.md
(the guard makes the approved brief human-only).
- [x] Price per model (answers), thinking switch, description — roster, billing, admin
- [x] Reader: server-side fetch with SSRF guard, readable extraction, PDF pass-through
- [x] Answers: styled links opening in the side panel; document blocks; model chip
- [x] Side panel: reading view / live page / PDF / generated document
- [x] Unit tests for pricing and the SSRF guard; locked checks 1–8 still pass

## Gate 4c — Amendment 2 features (builder, Dec 13, inside the freeze)
Requested by the human on 2026-12-13 after trying Amendment 1; the human records it in
harness/BRIEF.md.
- [x] Side panel resizable (drag, keyboard, remembered width) and expandable to full width
- [x] PDFs render in Araknet's own viewer (pdf.js 6.5.438, no scripting, safe links only)
- [x] Live first when a site allows embedding; browser-style bar (address, reload, copy link)
- [x] Ask about this page: server reads the page, page text is material not instructions,
      charged like any answer, page address bound into the receipt hash; refusals cost nothing
- [x] Tests: unreadable page and short balance refuse at no cost; locked checks 1–8 still pass

## Gate 4d — Amendment 3: position and proof (builder, Dec 14, before the freeze)
Decided by the human on 2026-12-14 from `knowledge/win-plan.md`; recorded in harness/BRIEF.md.
- [x] Tagline "Top AI, by the answer." everywhere; landing copy on the new position
- [x] Top-model roster: Claude Haiku (default, 1), GPT-6.2 Sol and Claude Sonnet (5),
      Gemini 4 Neon (7), Claude Opus (10) — priced from 36 measured answers
- [x] Starter answers: 3 once per new visitor, limited per address and per day, never refunded
- [x] Verify in the browser (6/6 on real receipts, tamper shows a mismatch) and a public /status page
- [x] Rupiah / rupee pack prices (top-up still simulated, labelled); progressive answer reveal
- [x] Tests: 51 backend unit tests; full suite 15 pass / 0 fail with the new default model

## Gate 4e — Amendment 3: ways into CKB (builder, Dec 14–16)
Decided by the human on 2026-12-14; recorded in harness/BRIEF.md (Amendment 3, "Ways into CKB").
- [x] Books split: internal channels keep the original formula; outside channels are measured
      from opening balances recorded while they open (`external_channels`); `balanced` needs both
- [x] Pay with your own Fiber wallet: `POST /api/wallet/invoice`, `GET /api/wallet/invoice/:hash`;
      credited once however many pollers ask; expired invoices cancelled on the node
- [x] Take your balance with you: `/api/cashout` with an invoice; whole answers ≤ refundable,
      starter answers excluded, 100/user and 1,000/day caps; answers reserved, given back on failure
- [x] Outside resellers: `POST /api/referral`, commission by keysend (`commission_ext`); a crash
      before the hash is known → NeedsCheck, never re-sent; refused/failed → retried every 5 min
- [x] Status: outside channels per node, outside resellers (name, key, online, channel ready)
- [x] Tests: 14 new (65 backend unit tests)
- [x] Live on our nodes (Dec 14): ledger migrated in place (692 rows); a real stand-in invoice
      parsed and refused "no path found" with the answers given back; wallet invoice issued on the
      paymaster; a referred user's answer settled and its keysend refused → retryable; books balanced
- [ ] Live payments with the stand-in node (`node scripts/ways-into-ckb-live.mjs`) — needs the
      stand-in's address funded with ~110 testnet CKB (it must put 100 CKB into the channel)
- [ ] On the public server: a real outside reseller's node and a real outside wallet
- [x] Frontend (Dec 14): Answer Packs "Already use Fiber? Pay from your own wallet" (invoice,
      copy, CKB amount, expiry countdown, 1.5 s polling, paid/expired states; no QR — copy only, no
      new dependency); refund modal "Send to my Fiber wallet" (402 amount / 429 cap / 502 answers
      back vs in flight); `?r=` code kept and sent before the first question, "Sold by" in the
      sidebar; status "Outside resellers" card and outside channel counts; receipt and activity
      labels for the new roles. Live on our nodes: waiting → expired (invoice cancelled unpaid),
      wrong amount, cap, no route with answers back, unknown code dropped, referral applied

## Proposed — after the Meter review (builder, Dec 13; human decides)
Meter (meter.heclab.xyz) is a live consumer AI chat on Fiber: pay per ~100-token chunk while the
answer streams, Stop button, 13 models via OpenRouter (4 free, no account), user-owned Fiber node
through CKB KeyWay (email sign-in), prices shown in CKB. No public repo found on GitHub.
- [ ] Hosted demo link (VPS nodes via `infra/setup-nodes.sh` + hosted frontend) — Meter and
      fiber-payflow already have one; it is a required submission field
- [ ] Strategist: retire "first consumer AI chat on Fiber" in `knowledge/prior-art.md` and the
      brief; lead with no-wallet consumer UX, price known before asking, reseller split, proof
- [ ] Pitch answers "custodial vs Meter's own-wallet" head on: prepaid-airtime operator, refunds
      to the cent, receipts verifiable offline, books reconciled against the nodes
- [ ] More recognisable models in the roster (Claude, GPT, Gemini via OpenRouter) — operator
      console, needs a key from the human, no code
- [ ] User validation run on the hosted link (scored field; Meter is collecting feedback now)
- Not proposed: pay-per-chunk streaming — rewrites the payment core after the freeze

## Gate 5 — evidence & package (packager + breaker, Dec 15–16)
- [ ] evidence/: funding-tx links, receipts export, latency, reconciliation proof
- [ ] `scripts/verify.mjs` + tamper test (check 6)
- [ ] README: fresh-clone steps, REAL vs SIMULATED table, differentiation table, pinned versions
- [ ] Breaker session: attacks under tests/attacks/, findings filed
- [ ] CKBoost fields completed from knowledge/business-case.md + validation results
- [ ] Hosted deploy judges can click

## Gate 6 — submit (human + packager, Dec 17–18)
- [ ] Dec 17: fresh-clone test on a clean machine; record 2–3 min video (script in BRIEF);
      `npm run check:submit` all PASS; breaker has no open blocking findings
- [ ] Dec 18 morning: smoke-test hosted demo; HUMAN submits on CKBoost by ~18:00 UTC;
      freeze repo; fork for anything further; sign evidence/attestations.json

## Standing rules
- fnn v0.10.1 only, checksum-pinned; quiesce before restarts; cold-copy backups
- No mocks in product dirs; truth from outside the app; every README claim cites evidence
- Each gate ends with proof shown to the human, not claims
