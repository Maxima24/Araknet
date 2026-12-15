"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { toDataURL } from "qrcode";
import { balanceKey, setAnswersLeft } from "@/features/account/hooks";
import {
  CHANNEL_FUNDING_CKB,
  SHANNONS_PER_CKB,
  WALLET_CHOICES,
  ckbText,
  countdown,
  requestWalletInvoice,
  rpcCommand,
  shortKey,
  toHex,
  useWalletInvoiceStatus,
} from "@/features/account/wallet";
import { answersText } from "@/features/chat/models";
import { getUserId } from "@/features/chat/session";
import { errorClass, errorMessage } from "@/lib/data/araknet/client";
import type { WalletInvoiceResponse } from "@/lib/data/types";
import { useAppStore } from "@/stores/app-store";

/* The quiet row under the rupiah packs: two optional doors for people who
   already use Fiber. Everyone else buys packs above and never sees CKB.
   - "Already run a Fiber node?" opens an invoice their own node pays.
   - "A Fiber wallet in this browser" is a full page load on purpose: /wallet
     is served with its own response headers, so it can't be a client-side hop. */
export function OwnFiberRow() {
  const [open, setOpen] = useState(false);
  return (
    <div className="fiberrow rev">
      <div className="tiny">ALREADY USE FIBER? · OPTIONAL · CKB TESTNET</div>
      <div className="fiberchoices">
        <button type="button" className="fiberchoice" onClick={() => setOpen(true)}>
          <b>Already run a Fiber node?</b>
          <span>Pay an invoice from it — the answers arrive when it settles.</span>
        </button>
        <a className="fiberchoice" href="/wallet">
          <b>A Fiber wallet in this browser</b>
          <span>No node needed — its keys stay on this device.</span>
        </a>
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
      <div className="modal walletmodal" role="dialog" aria-modal="true" aria-label="Pay from your Fiber node">
        <div className="tiny">PAY FROM YOUR FIBER NODE</div>
        {answers === null ? (
          <>
            <h2>How many answers?</h2>
            <p>
              Araknet&rsquo;s node makes an invoice for the exact amount in CKB, and your own Fiber node on CKB
              testnet pays it. The answers are yours the moment it settles.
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
            <BrowserWalletLine>No node? Use a Fiber wallet in this browser instead.</BrowserWalletLine>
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
    showToast(`${answersText(status.answers)} added from your Fiber node`);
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
          Your node paid {ckbText(invoice.amountShannons)} over Fiber. {answersText(status?.answers ?? answers)} added —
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
                {invoice.payee && (
                  <div>
                    <dt>Our node key</dt>
                    <dd>
                      <CopyText text={invoice.payee} label="Copy Araknet's node key">
                        {shortKey(invoice.payee)}
                      </CopyText>
                    </dd>
                  </div>
                )}
                {invoice.nodeAddress && (
                  <div>
                    <dt>Our node address</dt>
                    <dd>
                      <CopyText text={invoice.nodeAddress} label="Copy Araknet's node address">
                        {shortKey(invoice.nodeAddress)}
                      </CopyText>
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
          <p className="walletwait" role="status">
            <span className="st-pulse on" aria-hidden="true" />
            <span>
              Waiting for your node to pay this invoice — this updates by itself. If it isn&rsquo;t paid in time, it
              simply expires and nothing is charged.
            </span>
          </p>
          <NodeSteps invoice={invoice} />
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
      {!paid && <BrowserWalletLine>No node? Use a Fiber wallet in this browser instead.</BrowserWalletLine>}
    </>
  );
}

/* The three calls a node owner runs: reach our node, open a channel if they
   have none, pay. Open by default — it is the whole point of this door. */
function NodeSteps({ invoice }: { invoice: WalletInvoiceResponse }) {
  return (
    <details className="nodesteps" open>
      <summary>How to pay it from your node</summary>
      <p className="stepsnote">
        Run these against your own node&rsquo;s RPC: replace <code>{"<your-node-rpc>"}</code> with its address, for
        instance <code>http://127.0.0.1:8227</code>.
      </p>
      <ol>
        <li>
          <b>Connect to Araknet&rsquo;s node.</b>
          {invoice.nodeAddress ? (
            <CommandBlock
              text={rpcCommand("connect_peer", { address: invoice.nodeAddress })}
              label="Copy the connect_peer command"
            />
          ) : (
            <p>
              Araknet&rsquo;s node isn&rsquo;t reachable from outside right now — your node needs a route to it through
              the Fiber network instead.
            </p>
          )}
        </li>
        {invoice.payee && (
          <li>
            <b>No channel with us yet? Open one.</b> It puts {CHANNEL_FUNDING_CKB.toString()} CKB from your
            node&rsquo;s on-chain testnet wallet into the channel (keep a little more there for fees); our node
            accepts it automatically. It&rsquo;s ready after a few block confirmations — run{" "}
            <code>list_channels</code> until it shows <code>ChannelReady</code>.
            <CommandBlock
              text={rpcCommand("open_channel", {
                pubkey: invoice.payee,
                funding_amount: toHex(CHANNEL_FUNDING_CKB * SHANNONS_PER_CKB),
                public: false,
              })}
              label="Copy the open_channel command"
            />
          </li>
        )}
        <li>
          <b>Pay the invoice.</b>
          <CommandBlock
            text={rpcCommand("send_payment", { invoice: invoice.invoice })}
            label="Copy the send_payment command"
          />
        </li>
      </ol>
    </details>
  );
}

/* "No node?" — the other door, a full page load to /wallet */
export function BrowserWalletLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="walletalt">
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

/* A command to paste into a terminal, with a copy button. */
export function CommandBlock({ text, label }: { text: string; label: string }) {
  return (
    <div className="cmdblock">
      <pre className="mono">{text}</pre>
      <CopyText text={text} label={label}>
        <Copy size={13} aria-hidden="true" /> Copy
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
