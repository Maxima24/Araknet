# On-chain proof (CKB Pudge testnet)

Payments between Araknet's Fiber nodes happen off chain, inside payment channels. Two moments
of a channel's life are real CKB transactions that anyone can inspect: the **funding**
transaction that locks CKB into the channel, and the **closing** transaction that pays each
side its final balance. This file lists both kinds for Araknet's channels and checks the
closing payout against the ledger.

Every transaction below was checked on 2026-12-13 against `https://testnet.ckb.dev/`, a
public CKB testnet endpoint that is **not** the one the nodes use (`testnet.ckbapp.dev`).
All are `committed`. The transaction ids are also in `evidence/onchain.json`.

## Channel funding (all opened 2026-12-11)

| Channel | Direction and purpose | Channel cell | Block | Funding transaction | Now |
|---|---|---|---|---|---|
| `0x0e3ad0d6…acc4059` | paymaster → reseller: commissions | 1,100 CKB | 23351227 | [`0x8fddc45e…8bfca9`](https://testnet.explorer.nervos.org/transaction/0x8fddc45e8f4dccd7fd1c24e908d3a76e333ab085e19cff634c902f112f8bfca9) | open |
| `0xfe87a998…696b947` | paymaster → reseller: duplicate | 1,100 CKB | 23351266 | [`0xb4b8633e…8cd9c0`](https://testnet.explorer.nervos.org/transaction/0xb4b8633e4b313076e1da7daa84effbcb37240eca319a6419ba61ec0a638cd9c0) | **closed** (below) |
| `0x8b857c06…cb2cbb8c0` | paymaster → AI service: answers | 3,100 CKB | 23351295 | [`0xbaf85726…791ca3`](https://testnet.explorer.nervos.org/transaction/0xbaf85726820a798eacbda9941dfcc2cb5b1a9ebeb0181aab0fe1a45e14791ca3) | open |
| `0xc3a4b787…ca4c09128` | AI service → paymaster: refunds | 1,100 CKB | 23351306 | [`0xb616a741…f35ac2`](https://testnet.explorer.nervos.org/transaction/0xb616a741904fa0a9019091bad3f2a727a545bf86647a029f5db6948f7df35ac2) | open |

Read from each funding transaction's inputs and outputs: the opening side put in the channel
amount (1,000 or 3,000 CKB), and the accepting side put in 100 CKB, the nodes' configured
`auto_accept_channel_ckb_funding_amount`. In each channel 100 CKB per side is held as a
reserve and is not spendable, which is why a 1,000 CKB channel shows 900 CKB spendable. Each
side also paid a few hundred shannons of network fee.

## Cooperative close of the duplicate channel (2026-12-13)

The second paymaster → reseller channel was opened by mistake on 2026-12-11. Commissions were
routed across both channels, so it carried real value. On 2026-12-13 the paymaster closed it
cooperatively (`shutdown_channel`, `force: false`, fee rate 1,000 shannons/KW). Commissions
continued on the remaining reseller channel.

- Closing transaction: [`0xa709d9581b939b6b2079dfbcb2724c25fd9cc0ac258ba9e0cb56489c3c52cde8`](https://testnet.explorer.nervos.org/transaction/0xa709d9581b939b6b2079dfbcb2724c25fd9cc0ac258ba9e0cb56489c3c52cde8)
- Shutdown requested 11:40:26 UTC; block 23373200 at 11:40:44 UTC (18 seconds later)
- Node state afterwards: `Closed`, flag `COOPERATIVE` (reported by the node at 11:41:14 UTC)

| | Shannons | CKB |
|---|---:|---:|
| Input: the channel's funding cell (output #0 of `0xb4b8633e…8cd9c0`) | 110,000,000,000 | 1,100.00 |
| Output to the paymaster's address | 99,976,999,472 | 999.76999472 |
| Output to the reseller's address | 10,023,000,000 | 100.23 |
| Network fee, paid by the paymaster as the side that closed | 528 | 0.00000528 |

### Does the payout match the books?

1. Just before the close, both nodes reported this channel at **paymaster 899.77 CKB,
   reseller 0.23 CKB** spendable, plus each side's 100 CKB reserve.
2. The reseller was paid **100.23 CKB**: its 100 CKB reserve back plus the **0.23 CKB** it
   earned. That is 23 commissions of 0.01 CKB (10% of a 0.1 CKB answer).
3. The paymaster was paid 1,000 − 0.23 CKB, minus the 528-shannon fee.
4. At the time of the close the ledger held **46 settled commissions, 0.46 CKB in total**.
   The reseller's two channels accounted for exactly that: 0.23 CKB paid out on chain by
   this close, and 0.23 CKB in the reseller channel that stays open.
5. Right after the close, `GET /api/reconcile` reported `"balanced": true`, with the
   reseller up 46,000,000 shannons, equal to the ledger's commission total.
   `backend/src/billing.js` counts a cooperatively closed channel at the final balance its
   node reports. Force-closed or aborted channels are not counted, so they would show as
   unbalanced rather than be hidden.
6. The full check suite then ran again on the remaining channels: all eight product checks
   passed, including the reseller split and refund, and reconciliation stayed balanced.

## Check it yourself

Open any link above in the Nervos testnet explorer, or ask any CKB testnet node:

```bash
curl -s -X POST https://testnet.ckb.dev/ -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"get_transaction","params":["0xa709d9581b939b6b2079dfbcb2724c25fd9cc0ac258ba9e0cb56489c3c52cde8"]}'
```
