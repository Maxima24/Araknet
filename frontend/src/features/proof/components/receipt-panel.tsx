"use client";

import { useRouter } from "next/navigation";
import { useReceiptRow } from "@/features/proof/hooks";
import { useAppStore } from "@/stores/app-store";
import type { Receipt } from "@/lib/data/types";

interface ReceiptPanelProps {
  userId: string;
  receipt: Receipt;
  onClose: () => void;
}

/* The opt-in technical side panel (screen 10) — every value is live: the
   amount and latency come from the answer's own settlement, the status and
   preimage from the ledger. */
export function ReceiptPanel({ userId, receipt, onClose }: ReceiptPanelProps) {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const { data: row, isLoading } = useReceiptRow(userId, receipt.paymentHash);

  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      showToast("Copied.");
    } catch {
      showToast("Clipboard unavailable — select the value to copy it.");
    }
  }

  return (
    <aside className="proof" aria-label="Answer receipt">
      <button type="button" className="smallbtn float-right" aria-label="Close" onClick={onClose}>
        ×
      </button>
      <div className="tiny">OPTIONAL TECHNICAL VIEW</div>
      <h2>Answer receipt</h2>
      <dl>
        <dt>Status</dt>
        <dd className={row?.status === "SETTLED" ? "status" : undefined}>
          {row?.status ?? (isLoading ? "Loading…" : "SETTLED")}
        </dd>
        <dt>Settled in</dt>
        <dd>{receipt.latencyMs} ms</dd>
        <dt>Payment amount</dt>
        <dd>{Number(receipt.amountShannons).toLocaleString("en-US")} shannons</dd>
        <dt>Network</dt>
        <dd>Fiber / Nervos CKB</dd>
        <dt>Payment hash</dt>
        <dd className="copyable" title="Copy" onClick={() => copy(receipt.paymentHash)}>
          {receipt.paymentHash}
        </dd>
        <dt>Preimage</dt>
        {row?.preimage ? (
          <dd className="copyable" title="Copy" onClick={() => copy(row.preimage as string)}>
            {row.preimage}
          </dd>
        ) : (
          <dd>{isLoading ? "Loading…" : "—"}</dd>
        )}
        <dt>Question &amp; answer digest</dt>
        <dd className="copyable" title="Copy" onClick={() => copy(receipt.qaSha256)}>
          {receipt.qaSha256}
        </dd>
      </dl>
      <p className="muted my-[22px] text-[13px]">
        A receipt proves payment settlement, not the factual accuracy of an AI answer.
      </p>
      <button type="button" className="btn outline" onClick={() => router.push("/receipts")}>
        Verify receipt ↗
      </button>
    </aside>
  );
}
