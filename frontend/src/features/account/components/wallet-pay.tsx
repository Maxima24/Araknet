"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { toDataURL } from "qrcode";
import { balanceKey, setAnswersLeft } from "@/features/account/hooks";
import {
  WALLET_CHOICES,
  ckbText,
  countdown,
  requestWalletInvoice,
  useWalletInvoiceStatus,
} from "@/features/account/wallet";
import { answersText } from "@/features/chat/models";
import { prefetchFiberJs } from "@/features/wallet/node";
import { getUserId } from "@/features/chat/session";
import { errorClass, errorMessage } from "@/lib/data/araknet/client";
import type { WalletInvoiceResponse } from "@/lib/data/types";
import { useAppStore } from "@/stores/app-store";

/* The quiet row under the rupiah packs: two optional ways to pay in CKB.
   Everyone else buys packs above and never sees CKB. Nothing here asks
   anyone to type a command.
   - "A Fiber wallet in this browser" is a full page load on purpose: /wallet
     is served with its own response headers, so it can't be a client-side hop.
   - "Another Fiber wallet" shows an invoice to scan or copy. */
export function OwnFiberRow() {
  const [open, setOpen] = useState(false);
  return (
    <div className="fiberrow rev">
      <div className="tiny">PAY WITH CKB · OPTIONAL · TESTNET</div>
      <div className="fiberchoices">
        <a className="fiberchoice" href="/wallet" onPointerEnter={prefetchFiberJs} onTouchStart={prefetchFiberJs}>
          <b>A Fiber wallet in this browser</b>
          <span>Nothing to install. Fund it from JoyID, MetaMask, UniSat or OKX.</span>
        </a>
        <button type="button" className="fiberchoice" onClick={() => setOpen(true)}>
          <b>Pay from another Fiber wallet</b>
          <span>Scan or copy an invoice. The answers arrive the moment it&rsquo;s paid.</span>
        </button>
      </div>
      {open && <NodePayModal onClose={() => setOpen(false)} />}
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

function NodePayModal({ onClose }: { onClose: () => void }) {
  const [answers, setAnswers] = useState<number | null>(null);
  return (
    <div
      className="modalback"
      onClick={(ev) => {
        if (ev.target === ev.currentTarget) onClose();
      }}
    >
      <div className="modal walletmodal" role="dialog" aria-modal="true" aria-label="Pay from a Fiber wallet">
        <div className="tiny">PAY FROM A FIBER WALLET</div>
        {answers === null ? (
          <>
            <h2>How many answers?</h2>
            <p>
              You get an invoice for the exact amount in CKB. Pay it from your Fiber wallet (CKB testnet), and
              the answers are yours the moment it settles.
            </p>
            <div className="walletchoices" role="group" aria-label="How many answers">
              {WALLET_CHOICES.map((n) => (
                <button type="button" className="smallbtn" key={n} onClick={() => setAnswers(n)}>
                  {n} answers ↗
                </button>
              ))}
            </div>
            <button type="button" className="btn outline" onClick={onClose}>
              Cancel
            </button>
            <BrowserWalletLine>No Fiber wallet? Use one in this browser. Nothing to install.</BrowserWalletLine>
          </>
        ) : (
          <NodeInvoice answers={answers} onClose={onClose} />
        )}
      </div>
    </div>
  );
}

function NodeInvoice({ answers, onClose }: { answers: number; onClose: () => void }) {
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
    showToast(`${answersText(status.answers)} added from your Fiber wallet`);
  }, [paid, invoice, status, qc, userId, showToast]);

  const timeLeft = invoice ? invoice.expiresAt - now : 0;

  return (
    <>
      <h2>{paid ? "Paid." : `${answers} answers.`}</h2>

      {failure ? (
        <p role="alert">{failure}</p>
      ) : !invoice ? (
        <p role="status">Making an invoice on Araknet&rsquo;s node…</p>
      ) : paid ? (
        <p role="status">
          Your wallet paid {ckbText(invoice.amountShannons)} over Fiber. {answersText(status?.answers ?? answers)} added —
          you have {answersText(status?.answersLeft ?? 0)} left.
        </p>
      ) : expired ? (
        <p role="status">This invoice expired before it was paid. Nothing was charged.</p>
      ) : (
        <>
          <p className="walletamount">
            <b>{ckbText(invoice.amountShannons)}</b> for {answersText(invoice.answers)}, on CKB testnet.
          </p>
          <div className="invoicegrid">
            <InvoiceQr text={invoice.invoice} />
            <div>
              <InvoiceBox text={invoice.invoice} />
              <dl className="walletfacts">
                <div>
                  <dt>Expires in</dt>
                  <dd className="mono">{timeLeft > 0 ? countdown(invoice.expiresAt, now) : "now — checking…"}</dd>
                </div>
              </dl>
            </div>
          </div>
          <p className="walletwait" role="status">
            <span className="st-pulse on" aria-hidden="true" />
            <span>
              Waiting for your wallet to pay. This updates by itself. If it isn&rsquo;t paid in time, it simply
              expires and nothing is charged.
            </span>
          </p>
          {invoice.nodeAddress && (
            <p className="nodeaddr">
              Your wallet needs a channel with Araknet&rsquo;s node.{" "}
              <CopyText text={invoice.nodeAddress} label="Copy Araknet's node address">
                <Copy size={13} aria-hidden="true" /> Copy our node&rsquo;s address
              </CopyText>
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
      {!paid && <BrowserWalletLine>No Fiber wallet? Use one in this browser. Nothing to install.</BrowserWalletLine>}
    </>
  );
}

/* "No Fiber wallet?" — the other door, a full page load to /wallet */
export function BrowserWalletLine({ children, lead = false }: { children: React.ReactNode; lead?: boolean }) {
  return (
    <p className={lead ? "walletalt lead" : "walletalt"}>
      <a href="/wallet">{children} ↗</a>
    </p>
  );
}

const capital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/* The invoice as a QR code, for a Fiber wallet with a camera. */
function InvoiceQr({ text }: { text: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setSrc(null);
    toDataURL(text, {
      errorCorrectionLevel: "L",
      margin: 2,
      width: 336,
      color: { dark: "#1b1116ff", light: "#f6eef0ff" },
    })
      .then((url) => live && setSrc(url))
      .catch(() => live && setSrc(null));
    return () => {
      live = false;
    };
  }, [text]);
  return (
    <figure className="invoiceqr">
      {src ? (
        // a data: URL made here in the browser; next/image adds nothing for it
        <img src={src} width={168} height={168} alt="QR code of the Fiber invoice" />
      ) : (
        <div className="qrwait" aria-hidden="true" />
      )}
      <figcaption>Scan with a Fiber wallet</figcaption>
    </figure>
  );
}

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

export function CopyText({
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
