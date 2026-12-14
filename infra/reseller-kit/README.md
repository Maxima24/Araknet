# Become an Araknet reseller

Araknet sells answers from top AI models one at a time, like phone credit. As a reseller,
you bring customers, and **you earn 10% of every answer they ask**. Your share is paid to
you automatically, answer by answer, over the Fiber payment network.

**This is a test run.** Everything runs on the CKB *testnet*. Testnet coins have no
money value: you can't earn or lose real money.

## What you earn

| A customer asks… | Price | You get |
|---|---|---|
| an everyday answer | 1 answer (0.1 CKB) | 0.01 CKB |
| a top-model answer, e.g. Claude Opus | 10 answers (1 CKB) | 0.1 CKB |

Each share arrives a fraction of a second after your customer's answer.

## What you need

- A Mac or a Linux computer that stays on and online while you want to earn.
- About 200 MB of free space.
- The **Araknet address** we send you. It starts with `/ip4/` and contains `/p2p/`.
- **About 110 free testnet CKB**, claimed from the Nervos testnet faucet in step 5. They're
  not real money. Your node puts 100 of them into its side of the channel with Araknet; the
  rest pays network fees.
- Fifteen minutes.

## Set it up

1. Put `reseller-node.sh` in your home folder.
2. Open **Terminal** (on a Mac: press Cmd+Space, type "Terminal", press Return).
3. Run this, with the address we sent you and your shop's name:
   ```
   bash reseller-node.sh setup "/ip4/…/p2p/…" "Toko Maju"
   ```
   It downloads the official Fiber node software and checks it against its published
   fingerprint. Then it asks you to choose a password. Keep the password safe: we never
   need it, and nobody from Araknet will ever ask for it.
4. Start your node:
   ```
   bash reseller-node.sh start
   ```
5. **Get free testnet CKB.** Copy the **"testnet address"** that `start` printed. Open
   https://faucet.nervos.org, paste the address and claim. Then check:
   ```
   bash reseller-node.sh status
   ```
   Repeat every minute or two until **"testnet CKB on chain"** shows at least 110 and the
   script says **READY**.
6. Send us the line **"your node public key"**. It's public, so it's safe to share.
   We then open a payment channel to you, and `status` shows "channels ready: 1".

## Check your earnings

```
bash reseller-node.sh status
```

This shows whether your node is running, whether it's connected to Araknet, and your
balance. Your balance grows with every answer your customers ask.

## Stop

```
bash reseller-node.sh stop
```

Your channel and your balance are kept. Run `start` again whenever you like.

## What it does on your computer

- It runs one program, the Fiber node, from the `araknet-reseller` folder in your home folder.
- It connects **out** to Araknet and to the Fiber test network. It doesn't open your
  computer to the internet. Nothing can connect in.
- Your key and your password never leave your computer.
- To remove everything, run `stop`, then delete the `araknet-reseller` folder. On the test
  network, nothing of value is lost.
