"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { EmptyState, GlassSkeleton } from "@/components/ui/empty-state";
import { useReveals } from "@/components/ui/motion";
import { WebCorner } from "@/components/ui/web-bg";
import { useProofData } from "@/features/proof/hooks";
import {
  VERIFIED_LINE,
  noProofNote,
  roleLabel,
  verdictText,
  verifyReceipt,
  type Verification,
} from "@/features/proof/verify";
import { getUserId } from "@/features/chat/session";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/utils/cn";

/* The opt-in proof area. Every figure on this page is live: receipts from
   the ledger, reconciliation from the backend, channel deltas measured on
   the Fiber nodes themselves. */
export function ReceiptsScreen() {
  const rootRef = useRef<HTMLElement>(null);
  useReveals(rootRef);
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []);
  const { data, isLoading, isError } = useProofData(userId);
  const recon = data?.recon;

  /* Verification results by payment hash: one row at a time, or all of them. */
  const [checks, setChecks] = useState<Record<string, Verification | "checking">>({});
  const [allNote, setAllNote] = useState({ text: "", ok: true });
  const checkable = (data?.receipts ?? []).filter((r) => r.preimage && r.payment_hash);
  async function verifyRow(preimage: string, hash: string) {
    setChecks((c) => ({ ...c, [hash]: "checking" }));
    const v = await verifyReceipt(preimage, hash);
    setChecks((c) => ({ ...c, [hash]: v }));
    return v;
  }
  async function verifyAll() {
    setAllNote({ text: "Checking…", ok: true });
    const results = await Promise.all(checkable.map((r) => verifyRow(r.preimage as string, r.payment_hash as string)));
    const ok = results.filter((v) => v.verdict === "match").length;
    setAllNote(
      results.some((v) => v.verdict === "unavailable")
        ? { text: "Your browser can only check receipts on a secure (https) page.", ok: false }
        : { text: `${ok}/${results.length} receipts verified in your browser.`, ok: ok === results.length },
    );
  }
  const done = Object.values(checks).filter((v): v is Verification => v !== "checking");
  const anyVerified = done.some((v) => v.verdict === "match");
  const anyFailed = done.some((v) => v.verdict === "mismatch" || v.verdict === "malformed");

  return (
    <AppShell title="Proof & receipts">
      <section className="page" ref={rootRef}>
        <WebCorner />
        <div className="tiny">OPTIONAL TECHNICAL VIEW</div>
        <h1>
          Proof, not <em>promises.</em>
        </h1>
        <p>
          This is a separate area for developers, judges and curious users. Ordinary chat does not
          display payment amounts.
        </p>

        <div className="panel rev">
          <h3 className="serif text-[26px]">Per-answer receipts</h3>
          <p className="my-3">
            Every answer&rsquo;s receipt proves itself — sha256(preimage) equals the payment hash
            locked on the payee node. Click a value to copy it, or let your browser check it.
          </p>
          {checkable.length > 0 && (
            <div className="verifybar">
              <button type="button" className="smallbtn" onClick={verifyAll}>
                <ShieldCheck aria-hidden="true" /> Verify all
              </button>
              <span role="status" className={allNote.ok ? undefined : "statusbad"}>
                {allNote.text}
              </span>
            </div>
          )}
          {isLoading && <GlassSkeleton rows={3} />}
          {isError && <p className="muted">Couldn&rsquo;t load proof data right now.</p>}
          {data?.receipts.length === 0 && (
            <EmptyState
              line="No receipts yet."
              sub="Ask your first question — every settled answer leaves its trace here."
            />
          )}
          {Boolean(data?.receipts.length) && (
            <div className="tablewrap">
              <table>
                <thead>
                  <tr>
                    <th>role</th>
                    <th>amount (shannons)</th>
                    <th>status</th>
                    <th>payment hash</th>
                    <th>preimage</th>
                    <th>check</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.receipts ?? []).map((r, i) => (
                    <tr key={i}>
                      <td>{roleLabel(r.role, r.welcome)}</td>
                      <td className="serif text-[19px]">
                        {Number(r.amount_shannons).toLocaleString("en-US")}
                      </td>
                      <td className={r.status === "SETTLED" ? "status" : "statusbad"}>
                        {r.status ?? "—"}
                      </td>
                      <CopyCell full={r.payment_hash} />
                      <CopyCell full={r.preimage} />
                      <td>
                        {r.preimage && r.payment_hash ? (
                          <VerifyCell
                            state={checks[r.payment_hash]}
                            onVerify={() => verifyRow(r.preimage as string, r.payment_hash as string)}
                          />
                        ) : noProofNote(r.role, r.status) ? (
                          <span className="muted nowrapnote">{noProofNote(r.role, r.status)}</span>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {anyFailed ? (
            <p className="verifyline bad">
              A receipt marked ✘ does not verify: sha256 of its preimage is not its payment hash.
            </p>
          ) : (
            anyVerified && <p className="verifyline">{VERIFIED_LINE}</p>
          )}
        </div>

        <div className="panel rev" style={{ "--rd": "100ms" } as React.CSSProperties}>
          <h3 className="serif text-[26px]">Reconciliation</h3>
          <p className="my-3">
            Ledger balance versus node-measured channel balance, in shannon.{" "}
            <Link href="/status" className="prooflink">
              Live status of the three nodes ↗
            </Link>
          </p>
          {recon ? (
            <>
              <div
                className={cn("seal", recon.balanced ? "ok" : "bad")}
                role="status"
                aria-label={recon.balanced ? "Balanced" : "Not balanced"}
              >
                <div>
                  <span className="tick">{recon.balanced ? "✔" : "✘"}</span>
                  <span className="big">{recon.balanced ? "Balanced" : "Not balanced"}</span>
                </div>
              </div>
              <p className="text-center text-[12px]">
                Channel deltas are read from the Fiber nodes themselves — the app&rsquo;s own ledger
                must match them exactly.
              </p>
              <div className="ledger mt-6">
                {recon.channelDeltas ? (
                  (["paymaster", "service", "reseller"] as const).map((n) => (
                    <div className="ledgerline" key={n}>
                      <span>{n} · measured channel delta</span>
                      <b>{recon.channelDeltas?.[n]}</b>
                    </div>
                  ))
                ) : (
                  <div className="ledgerline">
                    <span>All nodes</span>
                    <b>unavailable</b>
                  </div>
                )}
                <Line k="user spend" v={recon.userSpend + " shannons"} />
                <Line k="service receipts" v={recon.serviceReceipts} />
                <Line k="reseller receipts" v={recon.resellerReceipts} />
                <Line k="refunds" v={recon.refunds} />
                {recon.smokeTestSpend != null && <Line k="self-test spend" v={recon.smokeTestSpend} />}
                {recon.outside && (
                  <>
                    <Line k="from users' own wallets" v={recon.outside.walletIn} />
                    <Line k="to users' own wallets" v={recon.outside.walletOut} />
                    <Line k="outside resellers' 10%" v={recon.outside.commissionsOutside} />
                    <Line k="routing fees paid" v={recon.outside.feesPaid} />
                    <Line
                      k="channels to outside nodes"
                      v={recon.outside.balanced ? "balanced" : "not balanced"}
                    />
                  </>
                )}
              </div>
            </>
          ) : isError ? (
            <p className="muted">Couldn&rsquo;t load proof data right now.</p>
          ) : (
            <GlassSkeleton rows={4} />
          )}
        </div>
      </section>
    </AppShell>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <div className="ledgerline">
      <span>{k}</span>
      <b>{v}</b>
    </div>
  );
}

function VerifyCell({ state, onVerify }: { state?: Verification | "checking"; onVerify: () => void }) {
  if (!state) {
    return (
      <button type="button" className="smallbtn" onClick={onVerify}>
        Verify
      </button>
    );
  }
  if (state === "checking") return <span className="muted">Checking…</span>;
  return (
    <span
      className={state.verdict === "match" ? "status" : "statusbad"}
      title={state.computed ? "sha256(preimage) = " + state.computed : undefined}
    >
      {state.verdict === "match" ? "✔ " : "✘ "}
      {verdictText[state.verdict]}
    </span>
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
      className="copyable mono"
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
