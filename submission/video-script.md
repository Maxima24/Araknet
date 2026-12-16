# Demo video script: Araknet (about 2 min 50 s)

**The idea the video sells:** ChatGPT is a subscription for good reasons (you decide once, you
never watch a meter, the price is plannable). Araknet keeps those and sells top AI the way
Indonesians already buy mobile data: prepaid tiers at the pulsa counter, with Fiber settling
every answer and paying the shop that sold it. The video never argues against subscriptions;
it shows tiers that fit people a subscription doesn't.

**Record on the public link,** `https://51-21-195-212.sslip.io`, not on localhost, so judges
see the same thing they can open.

**Set-up**
- A fresh browser profile (so the 3 starter answers appear), browser zoom 100%, Do Not
  Disturb on, no bookmarks bar.
- Two windows side by side for scenes 3–4: the chat on the left (about 1100 px wide), **Proof
  & Receipts** on the right (about 800 px), same profile. Clicking into the right window
  reloads it, and the new payments appear within a second.
- A third tab on `/status`.
- Before recording, send one question from another profile so the server is warm, and run
  every prompt below once to check its answer is short and good.
- Record the voice separately at an unhurried pace (about 360 words). Burn captions in: many
  judges watch muted. Cut the AI's thinking time if you like, but never edit or speed up the
  "Paid in … ms" figures.

The CKBoost rule: walk through one complete user journey, show where Fiber is used, and call
out any simulated step. Every scene below serves that.

| Time | On screen | Spoken |
|---|---|---|
| 0:00–0:22 | Landing page: "Top AI, by the answer." | "ChatGPT is a subscription for good reasons: you decide once, and you never watch a meter. But in Indonesia, ChatGPT Plus costs Rp349,000 a month, nearly eight times what people spend on their phone. So only one or two in a hundred pay. Araknet keeps what works about a subscription, and sells it the way Indonesians already buy data: prepaid tiers." |
| 0:22–0:42 | **Answer Packs**: the three tiers, Try it / A week's worth / A month's worth, each with rupiah, "≈ US$" and what it buys. Choose **A week's worth** → the "SIMULATED TOP-UP" panel → **Add 100 answers**. | "Try it, a week's worth, or a month's worth: a month of three top-model answers a day is Rp45,000, about two and a half dollars, an eighth of Plus. Bought once, like pulsa: no card, no renewal, and the answers never expire. On testnet this purchase is simulated. Everything after it is real." |
| 0:42–1:10 | Side by side. Left: open the model picker (Everyday 1 answer; Top models 3–10, each with rupiah and dollars). Pick **Claude Sonnet** (5 answers). Ask: "Rewrite this CV summary for a junior accountant job: I finished my accounting degree in 2025, I'm careful with numbers and I want to grow in a big firm." Answers left 103 → 98. Click the right window: two new rows, the answer and the reseller's commission. | "Inside, the tiers continue: everyday models cost one answer, top models five to ten, and she sees the price before she asks. When the answer arrives, two Fiber payments have already settled: one pays the AI seller, and ten percent goes to the shop that sold her the pack, automatically, in about a tenth of a second." |
| 1:10–1:25 | Right window: **Verify all** → "n/n receipts verified in your browser". | "She doesn't have to trust our books. Her own browser checks every receipt against the payment itself." |
| 1:25–1:50 | Left: switch to **Claude Haiku** (1 answer). Ask: "Find me a short YouTube video on writing a CV summary." Click the link in the answer: the videos open in the side panel; pick one, it plays there. Then a news link → **Ask about this page**. | "For quick things, an everyday model: one answer. And everything a subscription app does, this does too: videos, links and PDFs open right here, and she can ask about the page she's reading." |
| 1:50–2:10 | `/status`: three nodes online, channels ready, last settle in ms, **Books: Balanced**. Then **Activity → Request refund → Return answers**; the refund appears. | "Behind it: three Fiber nodes on CKB testnet, and books that must match the nodes exactly. Unused answers come back as a real Fiber payment, something no subscription does." |
| 2:10–2:25 | **Answer Packs → Pay with CKB**: the browser Fiber wallet, or "Pay from another Fiber wallet" with its QR code. | "And for people who already hold CKB, the same tiers can be paid from a Fiber wallet in the browser, or from their own node." |
| 2:25–2:50 | Deck slide 9 (profitable at 1,000 and 10 million users), then the landing hero with the link. | "Every answer pays for itself: a 51 to 84 percent margin after the model and the shop's cut. So Araknet is profitable at a thousand users and at ten million, and every shop that sells it becomes a Fiber node. Top AI, by the answer." |

**If you have real users by then:** put a 10-second clip of one of them (with their
permission) right after 0:42, saying what they used it for. Real people beat any feature.

**One shot on a phone (optional, 5 s):** the packs or a chat on a real phone, recorded from
the phone's screen, over the 0:22 line. The customers are on phones.

## Checklist before publishing
- The simulated top-up is said out loud (0:22–0:42). The rules require simulated steps to be
  called out.
- No private data on screen: no admin page, no terminal with keys, no email or messages.
- Captions on.
- Under 3 minutes.
- Upload as unlisted or public, then paste the link into CKBoost Quest 3 and `README.md`.

## Facts behind the lines
- Rp349,000 a month, 7.8× Telkomsel's monthly spend per customer; 1–2% of SEA's gen-AI users
  pay: `knowledge/win-plan.md` §4.
- Rp45,000 for 500 answers = 100 Claude Sonnet answers (5 each), about 3 a day for a month;
  ≈ US$2.45 at Rp18,387/US$: `frontend/src/features/account/currency.ts`.
- Median settle 108 ms: `evidence/latency.md`. Margins 51–84%, profitable at 1,000 and
  10 million users: `knowledge/business-case.md`.
