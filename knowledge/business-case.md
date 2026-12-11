# Araknet — streamlined business case, mapped to the scoring spec

The single edge everything ladders to: **the world's fastest-growing daily habit (asking an AI)
is monetized at zero for ~95% of its 1B+ daily users, because card rails cannot settle below
~$0.30 and the price needs to be ~$0.005. Fiber settles at a hundredth of a cent.** Every claim
in the submission is a consequence of that one arbitrage. Nothing outside this file's table goes
into the submission.

## The four economic engines (prepaid-airtime economics applied to AI)

1. **Markup × frequency**: wholesale $0.002–0.003/answer (budget model) → retail $0.005;
   gross margin ~$1.20–1.50/user/month at 20 questions/day. User saves 85% vs ChatGPT Plus.
2. **Float**: users prepay, we pay the model provider on terms — negative working capital.
3. **Breakage**: unspent prepaid balances (10–20% in airtime/gift-card precedent).
4. **Reseller distribution**: anyone resells answer-credit and earns commission split instantly
   per answer over Fiber — commission IS the CAC (≈ zero). The durable moat is the reseller
   network + the rail, not the markup (incumbents will keep cutting subscription prices).

Guard rails: LTV:CAC 4–8x at 10%/mo churn; model dies above ~25% churn; kill-thresholds are
pre-registered in the validation plan and stated openly (VC-judge language).

## Requirement → deliverable → edge (the submission skeleton)

| Required by the rules | We submit | Edge it carries |
|---|---|---|
| Project summary | One-liner + the 30¢-vs-½¢ ratio | The arbitrage |
| Target audience | Price-sensitive daily AI users, SEA-first (judges' region) | The 95% unmonetized, named and sized (Indonesia: 1% capture ≈ $5–7M ARR) |
| Market research | ChatGPT ~1.2B WAU / ~5–6% paying; ChatGPT Go ₹399→free→$8; $20 = 9.3% of monthly income in India, 4.9% Indonesia vs 0.28% US; India 90% prepaid, Indonesia ~97%; UPI ~25B txns/mo; Stripe's own "aggregate micro-charges" guidance | Demand proven by the incumbent's retreat; rails disqualified by the incumbent's own docs |
| User validation | 72h tests: Telegram bot with real small deposits (target ≥5 paying strangers), two-button pricing landing (≥60% choose pay-as-you-go, ≥10% signup), 48h return ≥25%; survey numbers presented pre-discounted ÷2 | Money moved > opinions; freshest data in the room (no published pay-per-use-vs-subscription study for AI exists) |
| PMF / market viability | Unit economics table + kill-thresholds | Honest numbers, problem-first |
| User acquisition / GTM | Reseller model + small top-ups via local wallets; launch where top-up culture exists | Airtime distribution economics |
| Hosted interface + video | Working app; 3-min script in harness/BRIEF.md | Invisible rail, felt not explained |
| Technical breakdown (how Fiber is used) | Per-answer invoice w/ sha256(q+a) in description; instant trust-free reseller split; refund-to-the-cent; preimage receipts + verify script. Why not Postgres: none of those three | Fiber load-bearing, not decorative |
| Mocked/simulated disclosure | REAL vs SIMULATED table — only the fiat top-up button is simulated (real testnet funds behind it) | The honesty that got AirFi defunded is our floor |
| Roadmap / further development | Same rail meters any digital good; reseller network as asset; fiat ramps via licensed VASP path | Moat = distribution + rail |

## Pitch beats (fixed)

1. Hook: "A card payment costs 30 cents. An AI answer costs half a cent. That's why 95% of the
   world's daily AI users have never paid a cent — the rail can't go where the price needs to be.
   Ours can."
2. Demo moment: judge tops up 50¢, asks three questions, watches the balance tick and the
   reseller's cut arrive, kills the app, reconnects, no double charge, refunds the remainder.
3. Close: "Prepaid airtime brought calls to five billion people who would never sign a contract.
   Araknet does that for intelligence — and the person who sold them airtime earns the margin
   that sells them AI."

Sources for every number: research_notes/Pay per thought AI execution/user_testing_and_pitch_evidence.md
(each stat carries URL + date + reliability tag).
