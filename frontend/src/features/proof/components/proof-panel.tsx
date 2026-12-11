"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { fetchProofData, proofKey, type ProofData } from "@/features/proof/hooks";
import { reducedMotion } from "@/features/chat/session";
import { useAppStore } from "@/stores/app-store";
import { ghost, iconBtn } from "@/components/ui/buttons";
import { cn } from "@/utils/cn";

export interface ProofHandle {
  open(focusHash?: string): void;
}

interface ProofPanelProps {
  userId: () => string;
  onClose: () => void;
}

/* The proof panel is the only place technical payment language appears. */
export const ProofPanel = forwardRef<ProofHandle, ProofPanelProps>(function ProofPanel(
  { userId, onClose },
  ref,
) {
  const dlgRef = useRef<HTMLDialogElement>(null);
  const hotRef = useRef<HTMLTableRowElement>(null);
  const qc = useQueryClient();
  const [data, setData] = useState<ProofData | null>(null);
  const [state, setState] = useState<"loading" | "error" | "ready">("loading");
  const [focusHash, setFocusHash] = useState<string | undefined>(undefined);

  useImperativeHandle(ref, () => ({
    open(hash?: string) {
      setData(null);
      setState("loading");
      setFocusHash(hash);
      dlgRef.current?.showModal();
      qc.fetchQuery({ queryKey: proofKey(userId()), queryFn: () => fetchProofData(userId()), staleTime: 0 })
        .then((d) => {
          setData(d);
          setState("ready");
        })
        .catch(() => setState("error"));
    },
  }));

  /* When opened from an answer's chip, bring that receipt row into view. */
  useEffect(() => {
    if (state === "ready" && hotRef.current) {
      hotRef.current.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
    }
  }, [state, focusHash]);

  const recon = data?.recon;

  return (
    <dialog
      ref={dlgRef}
      aria-labelledby="proof-title"
      onClose={onClose}
      className="fixed inset-0 left-auto m-0 h-dvh max-h-dvh w-[min(640px,100%)] max-w-none overflow-y-auto rounded-none border-0 border-l border-line bg-panel p-[22px] text-text"
    >
      <div className="flex items-center justify-between">
        <h3 id="proof-title" className="m-0 mb-2 text-[17px] font-bold">
          Proof
        </h3>
        <button
          type="button"
          className={cn(ghost, iconBtn)}
          aria-label="Close"
          onClick={() => dlgRef.current?.close()}
        >
          {"✕"}
        </button>
      </div>
      <p className="my-[6px] text-dim">
        Every answer&rsquo;s receipt proves itself — sha256(preimage) equals the payment hash locked on
        the payee node.
      </p>

      <h4 className="mb-2 mt-[22px] text-sm font-bold">
        Receipts <span className="text-xs font-normal text-dim">(click a value to copy it)</span>
      </h4>
      <div className="overflow-x-auto rounded-[10px] border border-line">
        <table className="w-full border-collapse font-mono text-xs [&_tr:last-child_td]:border-b-0">
          <thead>
            <tr>
              <Th>role</Th>
              <Th>amount (shannons)</Th>
              <Th>status</Th>
              <Th>payment hash</Th>
              <Th>preimage</Th>
            </tr>
          </thead>
          <tbody>
            {(data?.receipts ?? []).map((r, i) => {
              const hot = Boolean(focusHash && r.payment_hash === focusHash);
              const cell = cn(
                "border-b border-line px-[10px] py-[7px] text-left whitespace-nowrap",
                hot && "bg-me",
              );
              return (
                <tr key={i} ref={hot ? hotRef : undefined}>
                  <td className={cn(cell, hot && "shadow-[inset_2px_0_var(--color-accent)]")}>
                    {r.role ?? "—"}
                  </td>
                  <td className={cell}>{Number(r.amount_shannons).toLocaleString("en-US")}</td>
                  <td className={cn(cell, r.status === "SETTLED" ? "text-ok" : "text-bad")}>
                    {r.status ?? "—"}
                  </td>
                  <CopyCell className={cell} full={r.payment_hash} />
                  <CopyCell className={cell} full={r.preimage} />
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <h4 className="mb-2 mt-[22px] text-sm font-bold">Reconciliation</h4>
      <div className="rounded-[10px] border border-line px-[14px] py-3 font-mono text-[12.5px]">
        {state === "loading" && "Loading…"}
        {state === "error" && "Couldn't load proof data right now."}
        {state === "ready" && recon && (
          <>
            <ReconRow label="user spend" value={recon.userSpend + " shannons"} />
            <ReconRow label="service receipts" value={recon.serviceReceipts} />
            <ReconRow label="reseller receipts" value={recon.resellerReceipts} />
            <ReconRow label="refunds" value={recon.refunds} />
            {recon.smokeTestSpend != null && (
              <ReconRow label="self-test spend" value={recon.smokeTestSpend} />
            )}
            {recon.channelDeltas ? (
              <>
                <ReconRow label="channel delta: paymaster" value={recon.channelDeltas.paymaster} />
                <ReconRow label="channel delta: service" value={recon.channelDeltas.service} />
                <ReconRow label="channel delta: reseller" value={recon.channelDeltas.reseller} />
              </>
            ) : (
              <ReconRow label="channel deltas" value="unavailable" />
            )}
            <div
              className={cn(
                "mt-[10px] border-t border-line pt-[10px] text-center text-[15px] font-bold",
                recon.balanced ? "text-ok" : "text-bad",
              )}
            >
              {recon.balanced ? "BALANCED ✔" : "NOT BALANCED ✘"}
            </div>
          </>
        )}
      </div>
      <p className="my-[6px] text-xs text-dim">
        Channel deltas are read from the Fiber nodes themselves — the app&rsquo;s own ledger must match
        them exactly.
      </p>
    </dialog>
  );
});

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="sticky top-0 whitespace-nowrap border-b border-line bg-panel px-[10px] py-[7px] text-left font-semibold text-dim">
      {children}
    </th>
  );
}

function truncated(v: string | null): string | null {
  if (!v) return null;
  return v.length > 20 ? v.slice(0, 12) + "…" + v.slice(-4) : v;
}

function CopyCell({ className, full }: { className: string; full: string | null }) {
  const tdRef = useRef<HTMLTableCellElement>(null);
  const showToast = useAppStore((s) => s.showToast);
  if (!full) return <td className={className}>—</td>;
  return (
    <td
      ref={tdRef}
      className={cn(className, "copyable cursor-copy hover:text-accent pointer-coarse:py-3")}
      title={full}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(full);
          showToast("Copied");
        } catch {
          showToast("Press ⌘C to copy: value is selected");
          if (tdRef.current) getSelection()?.selectAllChildren(tdRef.current);
        }
      }}
    >
      {truncated(full)}
    </td>
  );
}

function ReconRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-[14px] py-[2.5px]">
      <span className="text-dim">{label}</span>
      <span>{value}</span>
    </div>
  );
}
