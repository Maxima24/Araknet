"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { balanceKey, setAnswersLeft } from "@/features/account/hooks";
import {
  WALLET_CHOICES,
  ckbText,
  countdown,
  requestWalletInvoice,
  shortKey,
  useWalletInvoiceStatus,
} from "@/features/account/wallet";
import { answersText } from "@/features/chat/models";
import { getUserId } from "@/features/chat/session";
import { errorClass, errorMessage } from "@/lib/data/araknet/client";
import type { WalletInvoiceResponse } from "@/lib/data/types";
import { useAppStore } from "@/stores/app-store";

/* "Already use Fiber?" — a second door on the packs page for people with
   their own Fiber node or wallet: Araknet's paymaster makes an invoice, they
   pay it from their wallet, and the answers arrive when the node sees it
   paid. Everyone else keeps buying packs in rupiah above. */
export function WalletDoor() {
  const [answers, setAnswers] = useState<number | null>(null);
  return (
    <div className="panel walletdoor rev">
      <div className="tiny">ALREADY USE FIBER?</div>
      <h3 className="serif">Pay from your own wallet.</h3>
      <p>
        Have a Fiber node or wallet on CKB testnet? Pay an invoice straight from it and the answers are
        yours the moment it settles — no top-up in between. The invoice states the exact CKB amount.
      </p>
      <div className="walletchoices" role="group" aria-label="How many answers">
        {WALLET_CHOICES.map((n) => (
          <button type="button" className="smallbtn" key={n} onClick={() => setAnswers(n)}>
            {n} answers ↗
          </button>
        ))}
      </div>
      {answers !== null && <WalletInvoiceModal answers={answers} onClose={() => setAnswers(null)} />}
    </div>
  );
}

/* a clock for the expiry countdown, ticking once a second */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function WalletInvoiceModal({ answers, onClose }: { answers: number; onClose: () => void }) {
  const qc = useQueryClient();
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const [userId] = useState(() => getUserId());
  const [invoice, setInvoice] = useState<WalletInvoiceResponse | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const now = useNow();

  /* one invoice per opening (and per "make a new invoice") */
  useEffect(() => {
    let live = true;
    setInvoice(null);
    setFailure(null);
    requestWalletInvoice(userId, answers)
      .then((r) => live && setInvoice(r))
      .catch(
        (e) =>
          live &&
          setFailure(
            errorClass(e) === "refusal"
              ? capital(errorMessage(e))
              : "Couldn't make an invoice right now — the payment node may be busy. Try again.",
          ),
      );
    return () => {
      live = false;
    };
  }, [userId, answers, attempt]);

  const { data: status } = useWalletInvoiceStatus(userId, invoice?.paymentHash ?? null);
  const paid = status?.status === "paid";
  const expired = status?.status === "expired";

  /* paid: the balance pill and the lists catch up at once */
  const announced = useRef("");
  useEffect(() => {
    if (!paid || !invoice || !status || announced.current === invoice.paymentHash) return;
    announced.current = invoice.paymentHash;
    setAnswersLeft(qc, userId, status.answersLeft);
    qc.invalidateQueries({ queryKey: balanceKey(userId) });
    for (const key of ["activity", "receipts", "proof"]) qc.invalidateQueries({ queryKey: [key] });
    showToast(`${answersText(status.answers)} added from your wallet`);
  }, [paid, invoice, status, qc, userId, showToast]);

  const timeLeft = invoice ? invoice.expiresAt - now : 0;

  return (
    <div
      className="modalback"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div className="modal walletmodal" role="dialog" aria-modal="true" aria-label="Pay from your Fiber wallet">
        <div className="tiny">PAY FROM YOUR FIBER WALLET</div>
        <h2>{paid ? "Paid." : `${answers} answers.`}</h2>

        {failure ? (
          <p role="alert">{failure}</p>
        ) : !invoice ? (
          <p role="status">Making an invoice on Araknet&rsquo;s node…</p>
        ) : paid ? (
          <p role="status">
            Your wallet paid {ckbText(invoice.amountShannons)} over Fiber. {answersText(status?.answers ?? answers)}{" "}
            added — you have {answersText(status?.answersLeft ?? 0)} left.
          </p>
        ) : expired ? (
          <p role="status">This invoice expired before it was paid. Nothing left your wallet.</p>
        ) : (
          <>
            <p className="walletamount">
              <b>{ckbText(invoice.amountShannons)}</b> for {answersText(invoice.answers)}, on CKB testnet.
            </p>
            <InvoiceBox text={invoice.invoice} />
            <dl className="walletfacts">
              <div>
                <dt>Expires in</dt>
                <dd className="mono">{timeLeft > 0 ? countdown(invoice.expiresAt, now) : "now — checking…"}</dd>
              </div>
              {invoice.payee && (
                <div>
                  <dt>Paid to node</dt>
                  <dd>
                    <CopyText text={invoice.payee} label="Copy the payee node key">
                      {shortKey(invoice.payee)}
                    </CopyText>
                  </dd>
                </div>
              )}
              {invoice.nodeAddress && (
                <div>
                  <dt>Reach it at</dt>
                  <dd>
                    <CopyText text={invoice.nodeAddress} label="Copy the node address">
                      {invoice.nodeAddress.length > 40 ? shortKey(invoice.nodeAddress) : invoice.nodeAddress}
                    </CopyText>
                  </dd>
                </div>
              )}
            </dl>
            <p className="walletwait" role="status">
              <span className="st-pulse on" aria-hidden="true" /> Waiting for your wallet — this updates by itself.
            </p>
            {!invoice.nodeAddress && (
              <p className="simline">
                Your wallet needs a route to Araknet&rsquo;s paymaster node: a channel to it, or to a node that has
                one.
              </p>
            )}
          </>
        )}

        {paid ? (
          <button
            type="button"
            className="btn"
            onClick={() => {
              onClose();
              router.push("/chat");
            }}
          >
            Start asking ↗
          </button>
        ) : (
          (expired || failure) && (
            <button type="button" className="btn" onClick={() => setAttempt((a) => a + 1)}>
              Make a new invoice ↗
            </button>
          )
        )}
        <button type="button" className="btn outline" onClick={onClose}>
          {paid || expired || failure ? "Close" : "Cancel"}
        </button>
      </div>
    </div>
  );
}

const capital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/* The invoice itself: select it with one click, or copy it. */
function InvoiceBox({ text }: { text: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="invoicebox">
      <textarea
        ref={ref}
        className="mono"
        readOnly
        value={text}
        rows={4}
        aria-label="Fiber invoice"
        onFocus={(e) => e.currentTarget.select()}
      />
      <CopyText text={text} label="Copy the invoice" select={() => ref.current?.select()}>
        <Copy size={14} aria-hidden="true" /> Copy invoice
      </CopyText>
    </div>
  );
}

function CopyText({
  text,
  label,
  select,
  children,
}: {
  text: string;
  label: string;
  select?: () => void;
  children: React.ReactNode;
}) {
  const showToast = useAppStore((s) => s.showToast);
  return (
    <button
      type="button"
      className="smallbtn copybtn"
      aria-label={label}
      title={text}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          showToast("Copied.");
        } catch {
          select?.();
          showToast(select ? "Press ⌘C to copy: it's selected" : "Clipboard unavailable.");
        }
      }}
    >
      {children}
    </button>
  );
}
