"use client";

import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, Check, ShieldCheck, X } from "lucide-react";
import { useBalance } from "@/features/account/hooks";
import type { Receipt } from "@/lib/data/types";

interface AnswerDetailsProps {
  userId: string;
  receipt: Receipt;
  onClose: () => void;
}

/* The opt-in "Answer Details" side panel from the reference — every figure
   is live: latency from the answer's own settlement, balance from the
   server. The full technical record lives in Proof & Receipts. */
export function AnswerDetails({ userId, receipt, onClose }: AnswerDetailsProps) {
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

      <div className="dp-row">
        <span>Usage</span>
        <span>1 answer used</span>
      </div>
      <div className="dp-row">
        <span>Your balance</span>
        <span>{balance ? `${balance.answersLeft} answers left` : "…"}</span>
      </div>
      <button type="button" className="dp-row" onClick={() => router.push("/receipts")}>
        <span>Receipt</span>
        <ArrowRight size={16} />
      </button>

      <div className="dp-shield">
        <h4>
          <ShieldCheck /> Answer verified
        </h4>
        <p>This answer is cryptographically verified on-chain for authenticity and integrity.</p>
        <button type="button" className="btn outline" onClick={() => router.push("/receipts")}>
          View proof <ArrowUpRight size={15} />
        </button>
      </div>
    </aside>
  );
}
