"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { balanceKey, cashOut, setAnswersLeft, starterLeft } from "@/features/account/hooks";
import { BrowserWalletLine, CommandBlock } from "@/features/account/components/wallet-pay";
import { cashOutToWallet, ckbText, rpcCommand, shortKey, toHex } from "@/features/account/wallet";
import { answersText } from "@/features/chat/models";
import { getUserId } from "@/features/chat/session";
import { useReceipts } from "@/features/proof/hooks";
import { errorClass, errorMaxAnswers, errorMessage, errorStatus } from "@/lib/data/araknet/client";
import type { ReceiptRow } from "@/lib/data/types";

const STARTER_KEPT = "Starter answers are on us, so they can't be returned — they're yours to ask with.";

/* What one answer is worth in shannons, read from the user's own ledger rows
   (a pack of n answers is n × the price), so the wallet door never carries a
   price of its own. */
function answerShannons(rows: ReceiptRow[] | undefined): bigint | null {
  for (const r of rows ?? []) {
    if (!Number.isInteger(r.answers) || r.answers <= 0) continue;
    if (r.role !== "topup" && r.role !== "answer" && r.role !== "wallet_in") continue;
    try {
      const v = BigInt(r.amount_shannons) / BigInt(r.answers);
      if (v > 0n) return v;
    } catch {
      /* a row without a usable amount */
    }
  }
  return null;
}

const capital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/* Screen 08 — refund of unused answers, wired to POST /api/cashout. Counts
   answers, never currency; the exact figures live in the proof area.
   Starter answers are spent first and are never paid out: the modal says how
   many of the balance are returnable, by the same rule the server applies.
   For people who already use Fiber there is a second way out: send the
   answers' worth to their own wallet, by an invoice they make there. */
export function RefundModal({ answersLeft, onClose }: { answersLeft: number | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []); // the /refund route renders this on the server too
  const { data: rows } = useReceipts(userId, Boolean(answersLeft));
  const [result, setResult] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [toWallet, setToWallet] = useState(false);
  const left = answersLeft ?? 0;
  const starter = rows ? Math.min(left, starterLeft(rows)) : 0;
  const returnable = left - starter;
  const none = left === 0;
  const onlyStarter = !none && returnable === 0;

  async function confirm() {
    setPending(true);
    try {
      await cashOut(userId);
      setAnswersLeft(qc, userId, 0);
      for (const key of ["activity", "receipts", "proof"]) qc.invalidateQueries({ queryKey: [key] });
      setResult(
        `Done — your ${answersText(returnable)} ${returnable === 1 ? "was" : "were"} returned. ` +
          "The exact figures are in the proof area.",
      );
    } catch (e) {
      setResult(
        errorClass(e) !== "refusal"
          ? "Couldn't cash out right now — try again."
          : /starter/i.test(errorMessage(e))
            ? STARTER_KEPT
            : "You have no unused answers to return.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      className="modalback"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div className={toWallet ? "modal walletmodal" : "modal"} role="dialog" aria-modal="true" aria-label="Refund">
        <div className="tiny">{toWallet ? "SEND TO YOUR FIBER NODE" : "REFUND"}</div>
        <h2>Unused answers.</h2>
        {toWallet ? (
          <WalletPayout
            userId={userId}
            returnable={returnable}
            price={answerShannons(rows)}
            onBack={() => setToWallet(false)}
            onClose={onClose}
          />
        ) : (
          <>
            {result ? (
              <p>{result}</p>
            ) : none ? (
              <p>You have no unused answers to return.</p>
            ) : onlyStarter ? (
              <p>
                Your {answersText(starter)} {starter === 1 ? "is a starter answer" : "are starter answers"} — on us,
                so there&rsquo;s nothing to return. {starter === 1 ? "It’s" : "They’re"} yours to ask with.
              </p>
            ) : (
              <p>
                Return your {returnable} unused answer{returnable === 1 ? "" : "s"}? What they&rsquo;re worth goes
                back to you.
                {starter > 0 &&
                  ` Your ${answersText(starter)} on us ${starter === 1 ? "isn't" : "aren't"} refundable and ${
                    starter === 1 ? "ends" : "end"
                  } with the refund.`}
              </p>
            )}
            {!result && !none && !onlyStarter && (
              <button type="button" className="btn" disabled={pending} onClick={confirm}>
                Return answers ↗
              </button>
            )}
            <button type="button" className="btn outline" onClick={onClose}>
              {result || none || onlyStarter ? "Close" : "Cancel"}
            </button>
            {!result && !none && !onlyStarter && (
              <button type="button" className="walletswitch" onClick={() => setToWallet(true)}>
                Run a Fiber node? Send to it instead
              </button>
            )}
            {!result && !none && !onlyStarter && (
              <BrowserWalletLine>Or into a Fiber wallet in this browser</BrowserWalletLine>
            )}
          </>
        )}
      </div>
    </div>
  );
}

type Outcome = { ok: boolean; text: string; hash?: string };

/* Paste an invoice made on your own Fiber node for up to the returnable
   answers; Araknet's paymaster pays it. The server checks the invoice (testnet,
   a whole number of answers, not one of Araknet's own nodes) before anything
   moves, and caps payouts per day while rupiah top-ups are simulated. When the
   price of an answer is known, the exact new_invoice command is shown. */
function WalletPayout({
  userId,
  returnable,
  price,
  onBack,
  onClose,
}: {
  userId: string;
  returnable: number;
  price: bigint | null;
  onBack: () => void;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [invoice, setInvoice] = useState("");
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [max, setMax] = useState(returnable);
  const [count, setCount] = useState(returnable);
  const worth = (n: number) => (price ? ` (${ckbText(price * BigInt(n))})` : "");
  const n = Math.min(Math.max(1, Math.floor(count) || 1), Math.max(1, max));

  function refresh() {
    qc.invalidateQueries({ queryKey: balanceKey(userId) });
    for (const key of ["activity", "receipts", "proof"]) qc.invalidateQueries({ queryKey: [key] });
  }

  async function send() {
    setPending(true);
    setOutcome(null);
    try {
      const r = await cashOutToWallet(userId, invoice.trim());
      setAnswersLeft(qc, userId, r.answersLeft);
      refresh();
      setOutcome({
        ok: true,
        text: `Sent — ${answersText(r.answers)} (${ckbText(r.paidOutShannons)}) went to your node over Fiber. You have ${answersText(r.answersLeft)} left.`,
        hash: r.receipt.paymentHash,
      });
    } catch (e) {
      const status = errorStatus(e);
      const msg = errorMessage(e);
      const cap = errorMaxAnswers(e);
      if (cap !== undefined) {
        setMax(cap);
        setCount((c) => Math.min(c, Math.max(1, cap)));
      }
      if (status === 402 && cap !== undefined)
        setOutcome({
          ok: false,
          text:
            cap > 0
              ? `Make the invoice for a whole number of answers, at most ${answersText(cap)}${worth(cap)}.`
              : capital(msg),
        });
      else if (status === 402 || status === 429) setOutcome({ ok: false, text: capital(msg) });
      else if (status === 400) setOutcome({ ok: false, text: "Paste a Fiber invoice made on your own node." });
      else if (status === 502) {
        refresh(); // reserved answers came back, or are still set aside
        setOutcome({
          ok: false,
          text: /in flight/i.test(msg)
            ? "The payment is still on its way — your answers stay set aside until it finishes. Check Activity in a minute."
            : "Couldn't reach your node over Fiber (no route to it) — your answers are back. Nothing was paid.",
        });
      } else setOutcome({ ok: false, text: "Couldn't send right now — try again." });
    } finally {
      setPending(false);
    }
  }

  if (outcome?.ok)
    return (
      <>
        <p role="status">{outcome.text}</p>
        {outcome.hash && (
          <p className="walletreceipt">
            Payment hash <span className="mono" title={outcome.hash}>{shortKey(outcome.hash)}</span> — it&rsquo;s in
            Proof &amp; Receipts too.
          </p>
        )}
        <button type="button" className="btn outline" onClick={onClose}>
          Close
        </button>
      </>
    );

  return (
    <>
      <p>
        Your Fiber node (CKB testnet) makes an invoice for a whole number of answers — up to {answersText(max)}
        {worth(max)} — and Araknet&rsquo;s node pays it over Fiber. Starter answers stay with you.
      </p>
      {price && max > 0 ? (
        <ol className="payoutsteps">
          <li>
            <label className="payoutcount">
              <b>How many answers?</b>
              <input
                type="number"
                min={1}
                max={max}
                step={1}
                value={count}
                aria-label="Answers to send"
                onChange={(e) => setCount(Number(e.target.value))}
              />
              <span>
                of {max}
                {worth(n)}
              </span>
            </label>
          </li>
          <li>
            <b>Make the invoice on your node</b> — replace <code>{"<your-node-rpc>"}</code> with its RPC address.
            <CommandBlock
              text={rpcCommand("new_invoice", {
                amount: toHex(price * BigInt(n)),
                currency: "Fibt",
                description: "Araknet cash-out",
                expiry: toHex(3600),
              })}
              label="Copy the new_invoice command"
            />
          </li>
          <li>
            <b>Paste the <code>invoice_address</code> it returns:</b>
          </li>
        </ol>
      ) : (
        <p>Make the invoice on your node with new_invoice (currency Fibt), then paste it here.</p>
      )}
      <textarea
        className="invoicepaste mono"
        rows={4}
        value={invoice}
        placeholder="fibt…"
        aria-label="Invoice from your Fiber node"
        spellCheck={false}
        onChange={(e) => setInvoice(e.target.value)}
      />
      <p className="simline payoutnote">
        Your node needs a channel with Araknet&rsquo;s node, or a route to it, for the payment to arrive. While rupiah
        top-ups are simulated on testnet, payouts have a daily cap.
      </p>
      {outcome && (
        <p role="alert" className="statusbad walletnote">
          {outcome.text}
        </p>
      )}
      <button type="button" className="btn" disabled={pending || invoice.trim().length < 20} onClick={send}>
        {pending ? "Sending…" : "Send to my node ↗"}
      </button>
      <button type="button" className="btn outline" onClick={onBack}>
        Back
      </button>
      <BrowserWalletLine>No node? A Fiber wallet in this browser can receive it too.</BrowserWalletLine>
    </>
  );
}
