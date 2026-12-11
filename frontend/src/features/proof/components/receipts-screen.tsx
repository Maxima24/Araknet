"use client";

import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { useProofData } from "@/features/proof/hooks";
import { getUserId } from "@/features/chat/session";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/utils/cn";

/* Screen 09 — the opt-in proof area. Every figure on this page is live:
   receipts from the ledger, reconciliation from the backend, channel deltas
   measured on the Fiber nodes themselves. */
export function ReceiptsScreen() {
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []);
  const { data, isLoading, isError } = useProofData(userId);
  const recon = data?.recon;

  return (
    <AppShell title="Proof & receipts">
      <section className="page">
        <div className="tiny">OPTIONAL TECHNICAL VIEW</div>
        <h1>
          Proof, not <em>promises.</em>
        </h1>
        <p>
          This is a separate area for developers, judges and curious users. Ordinary chat does not
          display payment amounts.
        </p>

        <div className="panel">
          <h3>Per-answer receipts</h3>
          <p className="my-3">
            Every answer&rsquo;s receipt proves itself — sha256(preimage) equals the payment hash locked
            on the payee node. Click a value to copy it.
          </p>
          <div className="tablewrap">
            <table>
              <thead>
                <tr>
                  <th>role</th>
                  <th>amount (shannons)</th>
                  <th>status</th>
                  <th>payment hash</th>
                  <th>preimage</th>
                </tr>
              </thead>
              <tbody>
                {(data?.receipts ?? []).map((r, i) => (
                  <tr key={i}>
                    <td>{r.role ?? "—"}</td>
                    <td>{Number(r.amount_shannons).toLocaleString("en-US")}</td>
                    <td className={r.status === "SETTLED" ? "status" : "statusbad"}>{r.status ?? "—"}</td>
                    <CopyCell full={r.payment_hash} />
                    <CopyCell full={r.preimage} />
                  </tr>
                ))}
                {isLoading && (
                  <tr>
                    <td colSpan={5} className="muted">
                      Loading…
                    </td>
                  </tr>
                )}
                {isError && (
                  <tr>
                    <td colSpan={5} className="muted">
                      Couldn&rsquo;t load proof data right now.
                    </td>
                  </tr>
                )}
                {data?.receipts.length === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      No receipts yet — ask your first question.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <h3>Reconciliation</h3>
          <p className="my-3">Ledger balance versus node-measured channel balance, in shannon.</p>
          {recon ? (
            <>
              <div className="tablewrap">
                <table>
                  <thead>
                    <tr>
                      <th>Node</th>
                      <th>Measured channel delta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recon.channelDeltas ? (
                      (["paymaster", "service", "reseller"] as const).map((n) => (
                        <tr key={n}>
                          <td className="capitalize">{n}</td>
                          <td>{recon.channelDeltas?.[n]}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td>All nodes</td>
                        <td>unavailable</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="tablewrap">
                <table>
                  <tbody>
                    <Row k="user spend" v={recon.userSpend + " shannons"} />
                    <Row k="service receipts" v={recon.serviceReceipts} />
                    <Row k="reseller receipts" v={recon.resellerReceipts} />
                    <Row k="refunds" v={recon.refunds} />
                    {recon.smokeTestSpend != null && <Row k="self-test spend" v={recon.smokeTestSpend} />}
                  </tbody>
                </table>
              </div>
              <p
                className={cn(
                  "mt-4 text-center text-[17px] font-bold",
                  recon.balanced ? "status" : "statusbad",
                )}
              >
                {recon.balanced ? "BALANCED ✔" : "NOT BALANCED ✘"}
              </p>
              <p className="mt-2 text-[12px]">
                Channel deltas are read from the Fiber nodes themselves — the app&rsquo;s own ledger must
                match them exactly.
              </p>
            </>
          ) : (
            <p className="muted">{isError ? "Couldn't load proof data right now." : "Loading…"}</p>
          )}
        </div>
      </section>
    </AppShell>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <tr>
      <td className="muted">{k}</td>
      <td>{v}</td>
    </tr>
  );
}

function truncated(v: string | null): string | null {
  if (!v) return null;
  return v.length > 20 ? v.slice(0, 12) + "…" + v.slice(-4) : v;
}

function CopyCell({ full }: { full: string | null }) {
  const tdRef = useRef<HTMLTableCellElement>(null);
  const showToast = useAppStore((s) => s.showToast);
  if (!full) return <td>—</td>;
  return (
    <td
      ref={tdRef}
      className="copyable"
      title={full}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(full);
          showToast("Copied.");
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
