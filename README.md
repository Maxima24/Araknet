<h1 align="center">
  <a href="https://51-21-195-212.sslip.io"><img src="docs/readme/hero.png" width="100%" alt="Araknet. Buy AI like airtime. Top AI, one answer at a time. Each answer is paid for over Fiber, in a fraction of a second."></a>
</h1>

<p align="center">
  <a href="https://51-21-195-212.sslip.io"><b>Try the app</b></a>
  &nbsp;·&nbsp;
  <a href="https://drive.google.com/file/d/1yf7csThOHcC2Tx1kpFwDD1aLT8X8YEgE/view" title="Play the 3-minute demo on Google Drive">Watch the 3-minute demo</a>
  &nbsp;·&nbsp;
  <a href="https://51-21-195-212.sslip.io/status">See the network live</a>
  &nbsp;·&nbsp;
  <a href="#run-it-yourself">Run it yourself</a>
</p>

**Araknet lets people buy top AI the way they buy phone credit: a little at a time, with no monthly bill.**

In Indonesia, ChatGPT Plus costs [Rp349,000 every month](knowledge/business-case.md), whether you use it or not. On Araknet, [Rp9,000 buys 100 answers](knowledge/business-case.md) from top AI like Claude, GPT, Gemini and DeepSeek. The answers don't disappear at the end of the month. They wait until you use them.

Packs are sold by the small shops where people already buy phone credit (*pulsa*). Every time you use an answer, the shop that sold your pack gets 10% of it, paid straight away over Fiber.

<a href="https://drive.google.com/file/d/1yf7csThOHcC2Tx1kpFwDD1aLT8X8YEgE/view" title="Play on Google Drive · 3:00 · captions in the picture"><img src="docs/readme/video.png" width="100%" title="Play on Google Drive · 3:00" alt="Play the 3-minute Araknet demo on Google Drive. Chapters: 0:00 start, 0:16 packs, 0:29 top-up, 0:38 models, 0:50 ask, 1:05 document, 1:13 payments, 1:29 verify, 1:42 tutorial, 2:04 nodes, 2:20 refund, 2:34 wallet, 2:48 close."></a>

<p align="center"><sub>
  Plays on Google Drive, captions in the picture.
  Offline: <a href="docs/demo/Araknet-3-Minute-Demo.mp4">the MP4 in this repo</a>
  · <a href="docs/demo/Araknet-3-Minute-Demo.en.srt">English subtitles (.srt)</a>
  · <a href="docs/DEMO.md">chapter guide</a>
</sub></p>

<p align="center">
  <a href="evidence/latency.md"><img src="docs/readme/stat-latency.png" width="32%" alt="Measured: 108 ms median Fiber payment across 20 testnet runs. Evidence: evidence/latency.md"></a>
  <a href="evidence/receipts.json"><img src="docs/readme/stat-receipts.png" width="32%" alt="Measured: 313 receipt hashes verified offline against the exported receipts. Evidence: evidence/receipts.json"></a>
  <a href="evidence/outside-node.md"><img src="docs/readme/stat-node.png" width="32%" alt="Measured: 10% commission, earned by a second machine on its own Fiber node. Evidence: evidence/outside-node.md"></a>
</p>

**In plain words:** a payment takes about a tenth of a second. We checked 313 payment receipts, and every one was real. A second computer, set up the way a shop's would be, really received its 10%.

Araknet runs on CKB testnet, a practice version of the network where the coins have no cash value. The AI answers are real and the payments really move between computers. Only paying in rupiah is pretend for now.

## What it does

Every picture below is the live website, captured on 18 December 2026.

<table>
<tr>
<td width="56%"><img src="docs/readme/shot-01.png" alt="The model picker. Deepseek and Claude Haiku cost 1 answer each, about Rp90. Deepseek Think costs 3, GPT-6.2 Sol 5, Claude Sonnet 5."></td>
<td>
<h3>Pick any AI, see the price first</h3>
<p>Some AI models are quick. Some are smarter and do more work. Araknet shows the price of each one before you ask, counted in answers.</p>
<p>A quick question costs 1 answer. A careful one from Claude Sonnet costs 5.</p>
</td>
</tr>
<tr>
<td>
<h3>Get a real document back</h3>
<p>She asked for a better summary for her CV. Araknet gave her a tidy 57-word document that opens right next to the chat.</p>
<p>She can copy it, download it or print it.</p>
</td>
<td width="56%"><img src="docs/readme/shot-02.png" alt="The Junior Accountant CV Summary open beside the chat, with Copy, Download and Print buttons."></td>
</tr>
<tr>
<td width="56%"><img src="docs/readme/shot-03.png" alt="A list of YouTube videos about writing a CV summary, open in a panel beside the chat."></td>
<td>
<h3>Watch videos without leaving the chat</h3>
<p>Next she wanted to learn to write a summary herself. One question, costing 1 answer, opened a list of videos beside the chat.</p>
<p>She can watch one and still see her conversation.</p>
</td>
</tr>
<tr>
<td>
<h3>See what every answer cost</h3>
<p>Tap the small "Verified response" label under any answer. It shows which AI answered, how many answers it used, and how long the payment took.</p>
<p>This one took 222 milliseconds, less than a quarter of a second.</p>
</td>
<td width="56%"><img src="docs/readme/shot-04.png" alt="Answer Details: answer settled, paid in 222 ms. Model Claude Sonnet. Used 5 answers. 98 answers left."></td>
</tr>
<tr>
<td width="56%"><img src="docs/readme/shot-05.png" alt="Proof and receipts: every payment row says settled, and 4 of 4 receipts are verified in the browser."></td>
<td>
<h3>Check every payment yourself</h3>
<p>Every payment is sent with a lock on it, and only the AI company's computer has the key. To collect the money, it has to hand over the key. That key is saved on your receipt.</p>
<p>Press "Verify all" and your own browser tries each key in its lock. If the key fits, the AI company really was paid. You don't have to take our word for it.</p>
</td>
</tr>
<tr>
<td>
<h3>Watch the money move, live</h3>
<p>Three computers do the paying. The Paymaster pays. The Service is paid for each answer. The Reseller is paid for the shop.</p>
<p>This page shows all three working right now. "Balanced" in green means Araknet's own records match what the three computers report.</p>
</td>
<td width="56%"><img src="docs/readme/shot-06.png" alt="The live status page: Paymaster, Service and Reseller nodes online. Books balanced. Last payment 108 ms, median of the last 50 is 111 ms, 184 answers settled."></td>
</tr>
<tr>
<td width="56%"><img src="docs/readme/shot-07.png" alt="Activity page: 101 answers left, buttons to add answers and request a refund, and a list of answers used and the pack added."></td>
<td>
<h3>Know exactly what's left</h3>
<p>Your balance in plain words: how many answers you have, every pack you added and every answer you used.</p>
<p>Changed your mind? Answers you paid for and didn't use can be refunded. The 3 free ones can't.</p>
</td>
</tr>
<tr>
<td>
<h3>A small pack or a big one</h3>
<p>It works like buying data for your phone: 25 answers for Rp2,250, 100 for Rp9,000, or 500 for Rp45,000.</p>
<p>You pay once. Nothing renews by itself, and your answers don't run out at the end of the month.</p>
</td>
<td width="56%"><img src="docs/readme/shot-08.png" alt="Answer packs: 25 answers for Rp2.250, 100 for Rp9.000, 500 for Rp45.000. Once, no renewal."></td>
</tr>
</table>

<img src="docs/readme/phones.png" width="100%" alt="Made for the phone in her pocket. Three phone screens: the landing page, the CV chat with its document, and the answer packs. The whole app works in the phone's web browser.">

> **Try it in one minute**
>
> 1. [Open Araknet](https://51-21-195-212.sslip.io). You get 3 free answers.
> 2. Pick Claude Haiku and ask anything. "3 answers left" becomes "2 answers left".
> 3. Open **Proof & Receipts** and press **Verify all**. Your browser checks the payment by itself.

## Why it runs on Fiber

When a shop sells you a pack, it should get its 10% every time you use an answer. For a quick answer, that is Rp9. Nobody can send Rp9 by bank transfer or card thousands of times a day. So normally the shop waits for the end of the month and hopes the money comes.

Fiber fixes this. Think of a tab at a food stall. The two sides set some money aside once and open the tab. After that they can pay each other tiny amounts, again and again, instantly. Only opening and closing the tab is written on the CKB blockchain ([see the records](evidence/onchain.md)). Everything in between is the two computers updating their tab.

So when she asks one question, two payments go out: 0.5 CKB to the AI company and 0.05 CKB to the shop. Each one takes about a tenth of a second ([measured](evidence/latency.md)). You can watch it at [1:13 in the demo](docs/DEMO.md).

<img src="docs/readme/flow.png" width="100%" alt="Who got paid? The Paymaster pays the Service node, the AI company, +0.5 CKB for the answer, and the Reseller node, the shop, +0.05 CKB, which is 10%.">

## How it works

1. She picks a model and asks her question.
2. Araknet checks that she has enough answers.
3. The AI writes the reply. Araknet holds on to it for a moment.
4. Araknet pays the AI company over Fiber, and pays the shop its 10%.
5. As soon as the payment arrives, she sees the reply and her balance goes down.

If the payment doesn't go through, her balance isn't touched. If she presses send twice, she pays once.

<details>
<summary><b>For engineers: the architecture</b></summary>
<br>

A Next.js chat sits in front of a Node.js billing service, a SQLite ledger and three Fiber nodes. The ledger knows what she can spend. The nodes know what everyone was paid. Araknet checks one against the other.

```mermaid
%%{init: {"theme": "base", "themeVariables": {"fontFamily": "Georgia, Times New Roman, serif", "primaryColor": "#160f12", "primaryTextColor": "#f3eae3", "primaryBorderColor": "#c51f39", "secondaryColor": "#160f12", "tertiaryColor": "#160f12", "lineColor": "#e5485f", "textColor": "#ab9da1", "edgeLabelBackground": "#0c080a"}}}%%
flowchart TD
    UI["Next.js chat"] -->|Question and model| API["Node.js billing service"]
    API <-->|Generate and hold reply| AI["Model provider"]
    API <-->|Balance and payment state| DB[("SQLite ledger")]
    API -->|Settle over Fiber| P["Paymaster"]
    P -->|Answer payment| S["Service node"]
    P -->|10% commission| R["Reseller node"]
    S -->|Refund unused paid credit| P
    API -->|Reply and receipt| UI
```

1. **Before the model runs**, [billing](backend/src/billing.js) checks the balance. A retried request returns the saved reply instead of charging twice.
2. **Before delivery**, the reply is held until the Fiber payment settles. Only then does the [ledger](backend/src/ledger.js) debit the balance. The commission is a separate payment with its own record.
3. **After settlement**, the browser can check any receipt by comparing `sha256(preimage)` with the payment hash, and the backend compares its books with the balances the nodes report. A restart recovers pending payments by hash.

[Technical specification](docs/SPEC.md) · [Fiber integration](backend/src/fiber.js) · [Independent node test](evidence/outside-node.md)

</details>

## Does the money add up?

One careful answer from Claude Sonnet uses 5 answers, which is Rp450. This is where the Rp450 goes.

<img src="docs/readme/margin.png" width="100%" alt="One rewrite, itemised. Prepaid value Rp450. Model call, typical, minus Rp151. Shop, 10%, minus Rp45. Collection, minus Rp3. Left before infrastructure, about Rp251. Source: knowledge/business-case.md.">

- **Rp151** pays the AI company. That is the typical cost we measured in our [cost study](knowledge/business-case.md).
- **Rp45** goes to the shop that sold the pack.
- **Rp3** pays for collecting the money.
- **About Rp251** is left for Araknet, before servers and staff.

A shop that sells one Rp9,000 pack earns Rp900 as the answers get used. In India, selling phone credit pays a shop about 1 to 4% ([investor case](knowledge/investor-case.md)). Araknet pays 10%.

### If a million people used it

These are estimates, not real sales. They use the costs from our 36-reply study, the shop's 10%, a 0.7% fee to collect the money, and Rp18,387 to the dollar.

| Paying customers | Requests per buyer per month | Revenue | Contribution | Margin |
| ---: | --- | ---: | ---: | ---: |
| 100,000 | 20 Haiku + 10 Sonnet | $34,263 | $21,177 | 61.8% |
| 1,000,000 | 20 Haiku + 10 Sonnet | $342,633 | $212,612 | 62.1% |
| 1,000,000 | 90 Sonnet | $2,202,643 | $1,222,940 | 55.5% |

"Contribution" is the money left after paying the AI companies, the shops, the collection fee and the servers. Salaries, advertising, support, free answers and taxes still come out of it.

If 1 in 10 of a million users pays, the first row applies. If a million paying buyers each ask Claude Sonnet three times a day, the model leaves **$1.22 of contribution per buyer per month**.

**The weak spot is very long answers.** If Sonnet replies cost twice as much, the margin in the last row falls to **22.0%**, and a very long answer can lose money today. The fix we plan is to charge by length: one answer per 1,000 words. [Check the maths and the stress tests](docs/ECONOMICS.md).

## What the money would do

A [90-day pilot](knowledge/investor-case.md) in one Indonesian city: 100 phone-credit shops, working with a licensed payment company. We would count how many buyers come back for a **second pack**, how many paid answers they use, and what each shop earns.

We only move to a second city if the pilot hits both targets:

- At least 10 buyers per shop, each buying at least 100 answers a month.
- Araknet keeps at least Rp50 of every Rp100 after costs (a 50% contribution margin), and more than half the shops are still selling after 90 days.

Before growing further we would test very long answers and how much money the channels can carry at once. In the last row of the table, a million buyers asking Claude Sonnet three times a day, Araknet would need to make **208 payments per second at peak** ([economics](docs/ECONOMICS.md)). Our speed test measured how fast one payment is, not how many can happen at the same time.

## What we're building next

None of this is built yet. Every item uses the same balance, the same shop counter and the same pay-per-use over Fiber, so each one is a new thing the shop can sell without anyone signing up again.

- **A memory that finds things.** Araknet will index her past chats and documents. She can ask "what did I write about Excel in my CV?" and it finds the answer without her pasting anything again.
- **More tools.** The AI will do jobs, not only talk: search the web, read a photo of a form, do exact sums with a calculator, and fill in a document for her.
- **Pictures.** Make an image, like a poster for a market stall, a logo or a birthday card. The price shows in answers before she presses go.
- **Video.** Short clips, priced the same way. Video costs more to make, so it uses more answers, and she sees how many first.
- **Voice and translation.** Speak to it and hear it answer, in Bahasa Indonesia, English and more.
- **Fair prices for long answers.** One answer per 1,000 words, so a long reply never costs Araknet money.
- **India.** Rupee packs are already in the app. India is ChatGPT's largest market by weekly users ([investor case](knowledge/investor-case.md)).
- **Other AI companies.** Any AI company can connect its own Fiber node and be paid each time someone uses it. Araknet takes a share of each sale, the way an app store does.
- **An assistant that can pay.** Her AI assistant could spend from her balance to use tools and data, within limits she sets.

## Why back Araknet

- **It already works.** On 18 December 2026 the [status page](https://51-21-195-212.sslip.io/status) showed three nodes online, 184 answers settled and the books balanced.
- **The price gap is huge.** A monthly AI plan costs Rp349,000 in Indonesia. That is 7.8 times what the average Telkomsel customer spends on their phone in a month. Only 1 to 2% of people in Southeast Asia pay for AI today ([business case](knowledge/business-case.md)). Araknet starts at Rp2,250.
- **Shops are paid to sell it.** In India, selling phone credit pays a shop about 1 to 4%. Araknet pays 10% of every answer, straight to the shop's own node. Every new shop brings its own customers and is only paid when they use Araknet.
- **The money comes in first.** Packs are paid for before any AI cost happens. There is no flat fee, so a heavy user brings in more money, not more cost.
- **It is cheap to run.** About 50 light users pay for today's single server, roughly $60 a month ([investor case](knowledge/investor-case.md)).
- **Every new AI product makes it bigger.** Pictures, video, voice and tools all sell from the same balance at the same counter.
- **We show the weak spots.** Very long answers and payment speed at very high volume are not solved yet, and this page says so.

## Claims

The proof behind the numbers on this page. Each line links to the record.

- **108 ms median settlement**, 251 ms p95 and zero failures across [20 direct testnet payments](evidence/latency.md). This measures payment time only. [Model response times](evidence/timings.md) are separate.
- **313 receipt hashes verified offline** against the [exported receipts](evidence/receipts.json). The export includes test payments. It does not measure customer adoption.
- **A second machine earned commission** and received a refund through [its own Fiber node](evidence/outside-node.md). A [browser wallet](evidence/browser-wallet.md) also opened and closed a channel.

## Run it yourself

With Node.js 24 you can check the receipts and the money model without a wallet or an API key. The [full test suite](docs/RUN.md) also needs funded testnet nodes.

```bash
node scripts/verify.mjs evidence/receipts.json
node scripts/business/scale-model.mjs
```

For the unit tests and offline checks from a fresh copy, install the dependencies first.

```bash
npm install
npm run check:fast
```

To run everything on your own machine, the [setup guide](docs/RUN.md) funds three Fiber nodes and opens their channels.

<br>

<p align="center">
  <img src="frontend/public/favicon.svg" width="40" alt="Araknet spider mark"><br>
  <sub><b>Araknet</b> · Top AI, by the answer.</sub><br>
  <sub><a href="docs/RUN.md">Local setup and tests</a> · <a href="docs/DEPLOY.md">Deployment</a> · <a href="docs/BUILD_LOG.md">Build history</a> · <a href="docs/BUILT_DURING_EVENT.md">Work completed during the event</a></sub>
</p>
