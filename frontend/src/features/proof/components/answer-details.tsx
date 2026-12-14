"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, Check, ShieldCheck, X } from "lucide-react";
import { useBalance } from "@/features/account/hooks";
import { answersText } from "@/features/chat/models";
import { useReceipts } from "@/features/proof/hooks";
import { VERIFIED_LINE, verifyReceipt, type Verification } from "@/features/proof/verify";
import type { Receipt } from "@/lib/data/types";
import { cn } from "@/utils/cn";

interface AnswerDetailsProps {
  userId: string;
  receipt: Receipt;
  /* answers this reply cost — its model's price */
  used: number;
  /* the model that answered, when known */
  modelLabel?: string;
  onClose: () => void;
}

/* The opt-in "Answer Details" side panel from the reference — every figure
   is live: latency from the answer's own settlement, balance from the
   server. The full technical record lives in Proof & Receipts. */
export function AnswerDetails({ userId, receipt, used, modelLabel, onClose }: AnswerDetailsProps) {
  const router = useRouter();
  const { data: balance } = useBalance(userId);

  return (
    <aside className="detailspanel" aria-label="Answer Details">
      <div className="dp-head">
        <h2>Answer Details</h2>
        <button type="button" className="dp-close" aria-label="Close" onClick={onClose}>
          <X size={18} />
        </button>
      </div>

      <div className="dp-card">
        <span className="dp-ok">
          <Check />
        </span>
        <div>
          <b>Answer settled</b>
          <span>Paid in {receipt.latencyMs} ms</span>
        </div>
      </div>

      {modelLabel && (
        <div className="dp-row">
          <span>Model</span>
          <span>{modelLabel}</span>
        </div>
      )}
      <div className="dp-row">
        <span>Usage</span>
        <span>Used {answersText(used)}</span>
      </div>
      <div className="dp-row">
        <span>Your balance</span>
        <span>{balance ? `${answersText(balance.answersLeft)} left` : "…"}</span>
      </div>
      <button type="button" className="dp-row" onClick={() => router.push("/receipts")}>
        <span>Receipt</span>
        <ArrowRight size={16} />
      </button>

      <VerifyReceipt userId={userId} paymentHash={receipt.paymentHash} />
      <button type="button" className="dp-proof" onClick={() => router.push("/receipts")}>
        View all receipts <ArrowUpRight size={15} />
      </button>
    </aside>
  );
}

const bare = (h: string | null | undefined) => String(h ?? "").replace(/^0x/, "").toLowerCase();

/* Check this answer's receipt right here: the browser recomputes
   sha256(preimage) and compares it with the payment hash. */
function VerifyReceipt({ userId, paymentHash }: { userId: string; paymentHash: string }) {
  const { data: rows, isError } = useReceipts(userId);
  const [result, setResult] = useState<Verification | "checking" | null>(null);
  const row = rows?.find((r) => r.role === "answer" && r.preimage && bare(r.payment_hash) === bare(paymentHash));

  async function check() {
    if (!row) return;
    setResult("checking");
    setResult(await verifyReceipt(row.preimage, row.payment_hash));
  }

  const done = result && result !== "checking" ? result : null;
  return (
    <div className={cn("dp-shield", done?.verdict === "match" && "ok", done && done.verdict !== "match" && "bad")}>
      <h4>
        <ShieldCheck />{" "}
        {done?.verdict === "match" ? "Receipt verified" : done ? "Receipt doesn't verify" : "Check this receipt"}
      </h4>
      <p role="status">
        {done?.verdict === "match"
          ? VERIFIED_LINE
          : done?.verdict === "unavailable"
            ? "Your browser can only run this check on a secure (https) page."
            : done
              ? "sha256(preimage) does not equal the payment hash — this receipt does not prove the answer was settled."
              : isError
                ? "Couldn't load this answer's receipt right now."
                : "Your browser can recompute sha256 of this answer's preimage and compare it with the payment hash — no need to trust Araknet."}
      </p>
      {!done && (
        <button type="button" className="btn outline" disabled={!row || result === "checking"} onClick={check}>
          {result === "checking" ? "Checking…" : rows && !row ? "Receipt not found" : "Verify"}
        </button>
      )}
    </div>
  );
}
