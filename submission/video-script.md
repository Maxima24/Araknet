# Demo video script: Araknet (2 min 50 s)

**Record on the public link,** `https://51-21-195-212.sslip.io`, not on localhost,
so judges see the same thing they can open.

**Set-up:** a fresh browser profile (so the 3 starter answers appear), screen at 1440×900,
browser zoom 100%. Have a second tab open on `https://51-21-195-212.sslip.io/status`. Record the voice separately,
or live, at an unhurried pace: about 330 words in total. The CKBoost rule is "walk through one
complete user journey, show where Fiber is used, call out any mocked steps". Every shot below
serves that.

| Time | On screen | Spoken |
|---|---|---|
| 0:00–0:15 | Landing page: "Top AI, by the answer." The note "3 answers on us" appears. | "Free AI is everywhere now. The best models aren't: they sit behind subscriptions that cost several times what people here spend on their phone in a month. Araknet sells them one answer at a time, in rupiah, like pulsa." |
| 0:15–0:35 | Click **Start asking**. Type: "Write a polite email to my landlord asking him to fix a leaking tap this week." Model chip: Claude Haiku, 1 answer. Send. The answer appears word by word; "answers left" goes 3 → 2. | "No sign-up, no wallet, no card. I ask, I get the answer, and one answer comes off my balance. Behind that, Araknet paid for this answer over a Fiber payment channel before showing it to me." |
| 0:35–0:55 | Click **Verified response** → Answer Details: "Paid in … ms", the model, then **Verify** → "Receipt verified". | "Here's the payment: it settled in about a tenth of a second. And this receipt can be checked by anyone. My own browser just did: the secret that unlocked the payment hashes to the payment's ID. I don't have to trust Araknet." |
| 0:55–1:20 | **Answer Packs**: prices in rupiah (Rp2,250 / Rp9,000 / Rp45,000). Choose 100 answers → the "SIMULATED TOP-UP" panel → **Add 100 answers**. | "To buy more, I choose a pack, priced like airtime. One thing is simulated in this demo, and it's this button: it adds answers without charging a card, because this runs on testnet. Everything after it is real." |
| 1:20–1:45 | Open the model picker: Everyday and Top models, each with answers and ≈ rupiah. Pick **Claude Opus** (10 answers, ≈ Rp900). Ask: "Explain how compound interest works, with a simple example in rupiah." Answer appears; balance drops by 10. | "When an answer matters, I pick a top model. Claude Opus costs ten answers, about nine hundred rupiah, and I see that before I ask. And it's still a single Fiber payment: ten times the answer price, in one go." |
| 1:45–2:10 | **Proof & Receipts** → **Verify all** → "n/n receipts verified in your browser". Point at an *answer* row and the *commission* row under it. | "Every answer has a second payment: ten percent to the reseller, the counter that sold me the pack. It's paid as its own Fiber payment the moment my answer settles. That's how the shop earns, with no invoices and no trust in our books." |
| 2:10–2:30 | Switch to the `/status` tab: three nodes online, channels ready, last payment in ms, **Books: Balanced**. | "This is live. Three Fiber nodes on CKB testnet: the operator, the AI seller, the reseller. And this check matters most: our books must equal what the nodes themselves report, every time." |
| 2:30–2:42 | **Activity → Request refund → Return answers**. The refund appears in Activity. | "Money isn't trapped. Unused answers go back as a real Fiber payment. The three free answers stay free." |
| 2:42–2:50 | The landing hero again, the link on screen. | "Top AI, by the answer. Paid over Fiber, sold by the shops people already use. Araknet." |

**Optional 20-second insert** (put it after 2:30, and trim the refund to 8 seconds): open
`/wallet` with a funded browser wallet and buy 10 answers from its channel (it settles in about
2 s), or show **Pay from another Fiber wallet** on /packs: a QR code to scan, no setup. "And if you do use crypto, you can pay from your own Fiber wallet, or take
your balance with you."

## Checklist before publishing
- The simulated top-up is said out loud (0:55–1:20). The rules require simulated steps to be
  called out.
- No private data on screen: no admin page, no terminal with keys, no email or messages.
- Captions on (many judges watch muted).
- Upload as unlisted or public, then paste the link into CKBoost Quest 3 and `README.md` if
  wanted.
