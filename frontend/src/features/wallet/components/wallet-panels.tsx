"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { toDataURL } from "qrcode";
import { setAnswersLeft, useBalance } from "@/features/account/hooks";
import { cashOutToWallet, requestWalletInvoice } from "@/features/account/wallet";
import { answersText } from "@/features/chat/models";
import { getUserId } from "@/features/chat/session";
import { EXPLORER_ADDRESS, EXPLORER_TX, FAUCET_URL, ckb } from "@/features/wallet/chain";
import { FIBER_CONFIRMATIONS, fundingTxHash, useFundingProgress } from "@/features/wallet/funding-progress";
import { randomPreimage } from "@/features/wallet/keys";
import { PRICE_SHANNONS, SHANNONS_PER_CKB, bothSigned, fromHex, hex } from "@/features/wallet/node";
import type { Channel, WalletState } from "@/features/wallet/use-wallet";
import { ApiError, araknet, errorMessage, errorStatus } from "@/lib/data/araknet/client";
import type { WalletInvoiceStatus } from "@/lib/data/types";
import { useAppStore } from "@/stores/app-store";

/* Channel sizes. Araknet's node accepts a channel from 100 CKB. About 100 CKB of each side is the
   channel's reserve (back on close), so Araknet's side starts with nothing to spend: it can only send back
   what was paid in.
   What stays at the address after funding must still be a valid cell (61 CKB), plus fees. */
const KEEP_AT_ADDRESS = 62n * SHANNONS_PER_CKB;
const MIN_TO_OPEN = 165n * SHANNONS_PER_CKB;
const MAX_CHANNEL = 1000n * SHANNONS_PER_CKB;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function copy(text: string, what: string) {
  navigator.clipboard
    ?.writeText(text)
    .then(() => useAppStore.getState().showToast(`${what} copied`))
    .catch(() => {});
}

/* ---------------------------------------------------------------- not funded / no channel */

export function FundPanel({ wallet }: { wallet: WalletState }) {
  const { chain, onchain, araknet, node } = wallet;
  const [qr, setQr] = useState("");
  const [opening, setOpening] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const address = chain?.address ?? "";

  useEffect(() => {
    if (!address) return;
    toDataURL(address, { margin: 1, width: 336, color: { dark: "#1a0d12", light: "#f6eef0" } })
      .then(setQr)
      .catch(() => setQr(""));
  }, [address]);

  const balance = onchain ?? 0n;
  const enough = onchain !== null && balance >= MIN_TO_OPEN;
  const funding = enough ? (balance - KEEP_AT_ADDRESS > MAX_CHANNEL ? MAX_CHANNEL : balance - KEEP_AT_ADDRESS) : 0n;
  const full = araknet?.channelSlotsLeft === 0;

  async function open() {
    if (!node || !araknet || !enough || full) return;
    setOpening(true);
    setFailure(null);
    try {
      await node.fiber.connectPeer({ address: araknet.wssAddress }).catch(() => {});
      for (let i = 0; i < 20; i++) {
        const peers = await node.fiber.listPeers();
        if (peers.peers?.some((p) => p.pubkey.replace(/^0x/, "") === araknet.pubkey)) break;
        await sleep(750);
      }
      await node.fiber.openChannel({ pubkey: araknet.pubkey, funding_amount: hex(funding), public: false });
      await wallet.refresh();
    } catch (e) {
      console.debug("open channel", e);
      setFailure(`The channel didn't open: ${errorMessage(e)}. Nothing left the address — try again in a minute.`);
    } finally {
      setOpening(false);
    }
  }

  return (
    <div className="walletcard">
      <h2>{enough ? "Ready to open a channel" : "Put testnet CKB in it"}</h2>
      <p>
        {enough
          ? "Your wallet has enough CKB. Opening a channel locks some of it with Araknet's node, so each answer can be paid in milliseconds."
          : `Send about ${araknet?.recommendedCkb ?? 200} testnet CKB to this address — from your own CKB wallet, or free from the faucet.`}
      </p>
      <div className="invoicegrid">
        <figure className="invoiceqr">
          {qr ? <img src={qr} alt="QR code of the wallet's CKB testnet address" /> : <div className="qrwait" />}
          <figcaption>CKB testnet address</figcaption>
        </figure>
        <div className="invoicebox">
          <textarea readOnly rows={4} value={address} aria-label="Wallet CKB testnet address" />
          <button type="button" className="smallbtn copybtn" onClick={() => copy(address, "Address")}>
            <Copy size={14} aria-hidden="true" /> Copy address
          </button>
          <dl className="walletfacts">
            <div>
              <dt>On chain</dt>
              <dd>
                <b>{onchain === null ? "reading…" : ckb(balance)}</b>
              </dd>
            </div>
            <div>
              <dt>Explorer</dt>
              <dd>
                <a className="walletlink" href={EXPLORER_ADDRESS + address} target="_blank" rel="noopener noreferrer">
                  view address ↗
                </a>
              </dd>
            </div>
          </dl>
        </div>
      </div>
      {!enough && (
        <div className="walletactions">
          <a className="btn" href="/wallet/fund">
            Fund from JoyID, MetaMask, UniSat or OKX →
          </a>
          <a className="btn outline" href={FAUCET_URL} target="_blank" rel="noopener noreferrer">
            Free testnet CKB (faucet) ↗
          </a>
        </div>
      )}
      {!enough && onchain !== null && balance > 0n && (
        <p className="walletnote">
          {ckb(balance)} so far — a channel needs at least {ckb(MIN_TO_OPEN)} here. This updates by itself.
        </p>
      )}
      {enough && (
        <div className="walletactions">
          <button type="button" className="btn" disabled={opening || full} onClick={open}>
            {opening ? "Opening…" : `Open a channel with Araknet (${ckb(funding)})`}
          </button>
        </div>
      )}
      {enough && (
        <p className="walletnote">
          {full
            ? "Araknet's node isn't taking new browser channels right now (each one locks testnet CKB on our side too). Try later."
            : `${ckb(funding)} goes into the channel, and the rest stays at the address. About 100 CKB of the channel is its reserve: you get it back when you close. Answers you buy can be sent back into the channel later.`}
        </p>
      )}
      {failure && <p className="walleterror">{failure}</p>}
    </div>
  );
}

/* ---------------------------------------------------------------- opening */

/* a clock from when the channel was proposed, so the wait never looks frozen */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}
const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const blockNo = (n: number) => `#${n.toLocaleString("en-US")}`;
const shortHash = (h: string) => `${h.slice(0, 6)}…${h.slice(-4)}`;

/* When each checkpoint was first seen done, as time since the click. A checkpoint already done
   when this panel appeared (after a reload) has no time: we didn't see when it happened. */
function useFirstSeen(channelId: string, done: boolean[]): (number | null)[] {
  const ref = useRef<{ id: string; at: (number | null | undefined)[] }>({ id: "", at: [] });
  const first = ref.current.id !== channelId;
  if (first) ref.current = { id: channelId, at: [] };
  const now = Date.now();
  done.forEach((d, i) => {
    if (d && ref.current.at[i] === undefined) ref.current.at[i] = first ? null : now;
  });
  return done.map((_, i) => ref.current.at[i] ?? null);
}

type StepState = "done" | "now" | "todo";

/* The opening, as checkpoints a person can watch tick by: Fiber's own channel states for the
   first three, then CKB testnet's view of the funding transaction (read through /ckb-rpc), down to
   each of the blocks Fiber waits for. The chain's latest block shows underneath, so even a slow
   testnet block reads as waiting, not broken. */
export function OpeningPanel({ channel, ckbRpcUrl }: { channel: Channel; ckbRpcUrl: string | null }) {
  const createdRaw = Number(fromHex((channel as { created_at?: string }).created_at)) || Date.now();
  const created = createdRaw > 1e14 ? createdRaw / 1000 : createdRaw; // fiber reports ms (or µs)
  const now = useNow();
  const name = channel.state.state_name;
  /* Fiber saves a channel's state when it has finished handling a message (channel.rs, end of
     handle), and handling Araknet's acceptance includes building this side's half of the funding
     transaction. So the node reports "request sent" until that half is built, then moves on. */
  const ourHalf = name !== "NegotiatingFunding";
  const signed = bothSigned(name, channel.state.state_flags);
  // the transaction's hash settles once both sides have signed
  const txHash = signed ? fundingTxHash(channel.channel_outpoint) : null;
  const p = useFundingProgress(txHash, ckbRpcUrl);
  const ready = name === "ChannelReady";
  const seen = ready || p.status === "pending" || p.status === "proposed" || p.status === "committed";
  const inBlock = ready || (p.status === "committed" && p.block !== null);
  const confs =
    p.block !== null && p.tip !== null ? Math.min(FIBER_CONFIRMATIONS, Math.max(0, p.tip - p.block)) : ready ? FIBER_CONFIRMATIONS : 0;
  const confirmed = ready || (inBlock && confs >= FIBER_CONFIRMATIONS);
  const done = [true, ourHalf, signed, seen, inBlock, confirmed, ready];
  const seenAt = useFirstSeen(channel.channel_id, done);
  // the request was sent when the channel was created, which the node records
  const at = seenAt.map((t, i) => (i === 0 ? created : t));
  const current = done.indexOf(false);
  const state = (i: number): StepState => (done[i] ? "done" : i === current ? "now" : "todo");

  const txLink = txHash ? (
    <a className="walletlink mono" href={EXPLORER_TX + txHash} target="_blank" rel="noopener noreferrer">
      {shortHash(txHash)} ↗
    </a>
  ) : null;
  const steps: { label: string; detail?: ReactNode }[] = [
    { label: "Request sent to Araknet’s node" },
    {
      label: "Your CKB added to the funding transaction",
      detail: !ourHalf ? "Your node gathers your CKB for the channel. This takes a few seconds." : undefined,
    },
    {
      label: "Araknet’s reserve added, signed by both sides",
      detail: ourHalf && !signed ? "Araknet’s node adds its 100 CKB reserve, then both nodes sign." : undefined,
    },
    {
      label: "Received by CKB testnet",
      detail: seen ? txLink : signed ? "Sending it to CKB…" : undefined,
    },
    {
      label: inBlock && p.block !== null ? `In CKB block ${blockNo(p.block)}` : "In a CKB block",
      detail:
        seen && !inBlock
          ? p.status === "proposed"
            ? "A miner has picked it up. CKB adds it to a block two blocks later."
            : "Waiting for a miner to pick it up, usually in the next block."
          : undefined,
    },
    {
      label: confirmed ? `Confirmed by ${FIBER_CONFIRMATIONS} more blocks` : `Confirmations: ${confs} of ${FIBER_CONFIRMATIONS}`,
      detail:
        inBlock && !confirmed
          ? `Fiber waits for ${FIBER_CONFIRMATIONS} blocks on top of it, so the channel can’t be undone. A block comes about every 8 seconds, sometimes slower.`
          : undefined,
    },
    {
      label: "Channel open for payments",
      detail: confirmed && !ready ? "Your node and Araknet’s are switching the channel on." : undefined,
    },
  ];
  const age = p.tipAt !== null ? Math.max(0, now - p.tipAt) : null;

  return (
    <div className="walletcard">
      <h2 className="walletsteps-h">
        Opening your channel <span className="mono walletclock">{clock(now - created)}</span>
      </h2>
      <ol className="walletsteps" aria-live="polite">
        {steps.map((st, i) => (
          <li key={i} data-state={state(i)}>
            <span className="ws-mark" aria-hidden="true">
              {done[i] ? <Check size={11} strokeWidth={3.5} /> : null}
            </span>
            <span className="ws-text">
              <span className="ws-label">{st.label}</span>
              {st.detail && <span className="ws-detail">{st.detail}</span>}
            </span>
            {at[i] !== null && <time className="mono ws-at">{clock(at[i]! - created)}</time>}
          </li>
        ))}
      </ol>
      {p.status === "rejected" && (
        <p className="walleterror">
          CKB testnet refused the funding transaction{p.reason ? ` (${p.reason})` : ""}. Nothing left your address.
        </p>
      )}
      {signed && p.tip !== null && age !== null && (
        <p className="walletchain">
          <span className={age > 60_000 ? "dotwait" : "dotok"} aria-hidden="true" />
          {age > 60_000
            ? `CKB testnet is slow right now: its last block (${blockNo(p.tip)}) was ${Math.round(age / 1000)} s ago. Your channel carries on when the next one comes.`
            : `CKB testnet is at block ${blockNo(p.tip)} · ${age < 3000 ? "just now" : `${Math.round(age / 1000)} s ago`}`}
        </p>
      )}
      <p className="walletnote">Usually 1–2 minutes. Keep this tab open and in front until it&rsquo;s ready.</p>
    </div>
  );
}

export function ClosingPanel({ wallet }: { wallet: WalletState }) {
  return (
    <div className="walletcard">
      <h2>Closing the channel</h2>
      <p className="walletwait">
        <span className="st-pulse on" aria-hidden="true" />
        The closing transaction is confirming on CKB testnet
      </p>
      <p className="walletnote">
        Your side of the channel goes back to this wallet&rsquo;s address
        {wallet.onchain !== null ? ` (on chain now: ${ckb(wallet.onchain)})` : ""}.
      </p>
    </div>
  );
}

/* ---------------------------------------------------------------- ready: buy, cash out, close */

const BUY_CHOICES = [10, 100, 500];

export function ReadyPanel({ wallet, channel }: { wallet: WalletState; channel: Channel }) {
  const qc = useQueryClient();
  const showToast = useAppStore((s) => s.showToast);
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []);
  const { data: balance } = useBalance(userId);
  const [working, setWorking] = useState<null | "buy" | "cashout" | "close">(null);
  const [note, setNote] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [custom, setCustom] = useState("");
  const [back, setBack] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  const node = wallet.node!;

  const local = fromHex(channel.local_balance);
  const remote = fromHex(channel.remote_balance);
  const canBuy = Number(local / PRICE_SHANNONS);
  const canReceive = Number(remote / PRICE_SHANNONS);
  const answersLeft = balance?.answersLeft ?? null;

  async function buy(n: number) {
    if (!userId || working || n < 1 || n > canBuy) return;
    setWorking("buy");
    setFailure(null);
    setNote(`Paying ${ckb(BigInt(n) * PRICE_SHANNONS)} from your channel…`);
    try {
      const inv = await requestWalletInvoice(userId, n);
      const sent = await node.fiber.sendPayment({ invoice: inv.invoice });
      let status = sent.status;
      let fee = fromHex(sent.fee);
      for (let i = 0; i < 60 && (status === "Created" || status === "Inflight"); i++) {
        await sleep(500);
        const p = await node.fiber.getPayment({ payment_hash: sent.payment_hash });
        status = p.status;
        fee = fromHex(p.fee);
        if (p.status === "Failed") throw new Error(p.failed_error || "the payment failed");
      }
      if (status === "Failed") throw new Error("the payment failed");
      if (status !== "Success") throw new Error("the payment is still in flight — it settles or fails by itself");
      // Araknet credits the answers the moment its node sees the invoice paid
      let credited: WalletInvoiceStatus | null = null;
      for (let i = 0; i < 20 && !credited; i++) {
        const s = await araknet<WalletInvoiceStatus>(
          "/api/wallet/invoice/" + encodeURIComponent(inv.paymentHash) + "?userId=" + encodeURIComponent(userId),
        );
        if (s.status === "paid") credited = s;
        else await sleep(800);
      }
      if (credited) {
        setAnswersLeft(qc, userId, credited.answersLeft);
        showToast(`${answersText(n)} added — paid from your browser wallet`);
        setNote(
          `Paid ${ckb(BigInt(n) * PRICE_SHANNONS)}${fee > 0n ? ` + ${ckb(fee)} fee` : ""} over Fiber · payment ${inv.paymentHash.slice(0, 12)}…`,
        );
      } else {
        setNote("Paid — Araknet is still crediting the answers. They appear in a moment.");
      }
      setCustom("");
    } catch (e) {
      console.debug("buy", e);
      setNote(null);
      setFailure(`Nothing was bought: ${errorMessage(e)}.`);
    } finally {
      setWorking(null);
      wallet.refresh().catch(() => {});
    }
  }

  async function cashOut() {
    const n = Number(back);
    if (!userId || working || !Number.isInteger(n) || n < 1) return;
    setWorking("cashout");
    setFailure(null);
    setNote(`Asking Araknet to send ${ckb(BigInt(n) * PRICE_SHANNONS)} into your channel…`);
    try {
      const inv = await node.fiber.newInvoice({
        amount: hex(BigInt(n) * PRICE_SHANNONS),
        currency: "Fibt",
        payment_preimage: randomPreimage(),
        expiry: hex(900),
        description: `Araknet: ${answersText(n)} back`,
      });
      const r = await cashOutToWallet(userId, inv.invoice_address);
      setAnswersLeft(qc, userId, r.answersLeft);
      showToast(`${ckb(BigInt(r.paidOutShannons))} is in your browser wallet`);
      setNote(`Received ${ckb(BigInt(r.paidOutShannons))} for ${answersText(r.answers)} · payment ${r.receipt.paymentHash.slice(0, 12)}…`);
      setBack("");
    } catch (e) {
      console.debug("cash out", e);
      setNote(null);
      const max = e instanceof ApiError ? e.maxAnswers : undefined;
      const status = errorStatus(e);
      setFailure(
        max !== undefined
          ? `Up to ${answersText(max)} can go back right now (starter answers stay on Araknet).`
          : status === 429
            ? "Today's limit for sending answers back is reached — try again tomorrow."
            : `Nothing was sent: ${errorMessage(e)}. Your answers are unchanged.`,
      );
    } finally {
      setWorking(null);
      wallet.refresh().catch(() => {});
    }
  }

  async function close() {
    if (working) return;
    setWorking("close");
    setFailure(null);
    try {
      await node.fiber.shutdownChannel({ channel_id: channel.channel_id, close_script: node.lock });
      setNote("Closing — your side of the channel is on its way back to the wallet's address.");
      await wallet.refresh();
    } catch (e) {
      setFailure(`The channel didn't close: ${errorMessage(e)}.`);
    } finally {
      setWorking(null);
      setConfirmClose(false);
    }
  }

  const customN = Number(custom);
  return (
    <>
      <div className="walletcard">
        <h2>Your channel with Araknet</h2>
        <dl className="walletfacts">
          <div>
            <dt>You can spend</dt>
            <dd>
              <b>{ckb(local)}</b> · {answersText(canBuy)}
            </dd>
          </div>
          <div>
            <dt>Araknet can send back</dt>
            <dd>{ckb(remote)}</dd>
          </div>
          <div>
            <dt>Answers on Araknet</dt>
            <dd>{answersLeft ?? "…"}</dd>
          </div>
        </dl>
      </div>

      <div className="walletcard">
        <h2>Buy answers</h2>
        <p>1 answer = 0.1 CKB, paid from your channel to Araknet&rsquo;s node. It settles in a moment.</p>
        <div className="walletchoices" role="group" aria-label="How many answers">
          {BUY_CHOICES.map((n) => (
            <button
              type="button"
              key={n}
              className="smallbtn"
              disabled={Boolean(working) || n > canBuy}
              onClick={() => buy(n)}
            >
              {answersText(n)} · {ckb(BigInt(n) * PRICE_SHANNONS)}
            </button>
          ))}
        </div>
        <div className="payoutcount walletcustom">
          <label htmlFor="wallet-custom">Or</label>
          <input
            id="wallet-custom"
            inputMode="numeric"
            value={custom}
            placeholder="25"
            onChange={(e) => setCustom(e.target.value.replace(/\D/g, ""))}
          />
          <button
            type="button"
            className="smallbtn"
            disabled={Boolean(working) || !(customN >= 1 && customN <= canBuy)}
            onClick={() => buy(customN)}
          >
            Buy {customN >= 1 ? answersText(customN) : "answers"}
          </button>
        </div>
      </div>

      <div className="walletcard">
        <h2>Send answers back to this wallet</h2>
        <p>
          Unused bought answers go back into your channel as CKB, at the price you paid. Starter answers stay on
          Araknet. Up to {answersText(canReceive)} fit in the channel right now.
        </p>
        <div className="payoutcount walletcustom">
          <label htmlFor="wallet-back">Answers</label>
          <input
            id="wallet-back"
            inputMode="numeric"
            value={back}
            placeholder="10"
            onChange={(e) => setBack(e.target.value.replace(/\D/g, ""))}
          />
          <button
            type="button"
            className="smallbtn"
            disabled={Boolean(working) || !(Number(back) >= 1 && Number(back) <= canReceive)}
            onClick={cashOut}
          >
            {working === "cashout" ? "Sending…" : "Send back"}
          </button>
        </div>
      </div>

      {note && <p className="walletnote walletstatus">{note}</p>}
      {failure && <p className="walleterror">{failure}</p>}

      <div className="walletcard walletquiet">
        <h2>Done with it?</h2>
        <p>
          Closing the channel returns your side ({ckb(local)}) to this wallet&rsquo;s address on CKB testnet. Answers
          you already bought stay on Araknet.
        </p>
        {!confirmClose ? (
          <button type="button" className="btn outline" disabled={Boolean(working)} onClick={() => setConfirmClose(true)}>
            Close the channel
          </button>
        ) : (
          <div className="walletactions">
            <button type="button" className="btn" disabled={Boolean(working)} onClick={close}>
              {working === "close" ? "Closing…" : "Yes, close it"}
            </button>
            <button type="button" className="btn outline" onClick={() => setConfirmClose(false)}>
              Keep it open
            </button>
          </div>
        )}
      </div>
    </>
  );
}
