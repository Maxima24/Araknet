# Araknet in three minutes

[Watch on Google Drive](https://drive.google.com/file/d/1yf7csThOHcC2Tx1kpFwDD1aLT8X8YEgE/view) · [Download the MP4](demo/Araknet-3-Minute-Demo.mp4) · [English subtitles](demo/Araknet-3-Minute-Demo.en.srt) · [Try the app](https://51-21-195-212.sslip.io)

[![Araknet demo showing the red spider mark and the prepaid AI product](demo/preview.jpg)](demo/Araknet-3-Minute-Demo.mp4)

If GitHub shows a file page, choose **Download raw file**. For offline playback, save the MP4 and SRT together. The recording includes synthetic English narration and on-screen captions.

| Start | What to check |
| --- | --- |
| 0:00 | A job applicant needs one paragraph rewritten. |
| 0:16 | Compare packs of 25, 100 and 500 answers. |
| 0:29 | The simulated top-up brings three starter credits to 103. No rupiah changes hands. |
| 0:38 | The model picker shows the cost before sending. |
| 0:50 | A Sonnet request uses five credits. Watch 103 become 98. |
| 1:05 | A 57-word CV summary appears as a document card. |
| 1:13 | The service and reseller receive separate Fiber payments. |
| 1:29 | Verify both payment hashes in the browser. |
| 1:42 | A one-credit search opens a tutorial beside the chat. |
| 2:04 | Check three nodes and compare the ledger with channel balances. |
| 2:20 | A separate demo account returns 100 paid credits. Two free credits are excluded. |
| 2:34 | A wallet invoice for 10 CKB appears. The walkthrough stops before payment. |
| 2:48 | Review the two tasks and the credits each used. |

## Check the money trail independently

The testnet refund reverses a channel payment. The demo does not send cash to a bank account. For a completed wallet payment and withdrawal, inspect the [outside node test](../evidence/outside-node.md) and [browser wallet run](../evidence/browser-wallet.md).

The browser computes SHA-256 of the payment preimage and compares it with the invoice hash. A match checks that the proof belongs to that hash. Check the [funding and payout records](../evidence/onchain.md) for separate evidence of channel movements.

[Back to the README](../README.md)
