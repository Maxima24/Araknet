"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { EmptyState, GlassSkeleton } from "@/components/ui/empty-state";
import { useReveals } from "@/components/ui/motion";
import { WebCorner } from "@/components/ui/web-bg";
import { RefundModal } from "@/features/account/components/refund-modal";
import { useActivity, useBalance } from "@/features/account/hooks";
import { getUserId } from "@/features/chat/session";
import { cn } from "@/utils/cn";

/* Balance controls plus the activity statement, straight from the live ledger. */
export function ActivityScreen({ initialRefundOpen = false }: { initialRefundOpen?: boolean }) {
  const router = useRouter();
  const rootRef = useRef<HTMLElement>(null);
  useReveals(rootRef);
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []);
  const { data: balance, isError: balanceFailed } = useBalance(userId);
  const activity = useActivity(userId);
  const [refundOpen, setRefundOpen] = useState(initialRefundOpen);

  const left = balance?.answersLeft ?? null;

  return (
    <AppShell title="Activity">
      <section className="page" ref={rootRef}>
        <WebCorner />
        <div className="tiny">YOUR ANSWERS</div>
        <h1>
          A little <em>perspective.</em>
        </h1>
        <p>Manage your answer balance and view your activity.</p>
        <div className="stats">
          <div className="stat rev">
            <span className="muted">Answers left</span>
            <strong>{left ?? (balanceFailed ? "—" : "…")}</strong>
          </div>
          <div className="stat rev" style={{ "--rd": "90ms" } as React.CSSProperties}>
            <span className="muted">Balance controls</span>
            <button type="button" className="btn outline mt-3" onClick={() => router.push("/packs")}>
              Add answers
            </button>
          </div>
          <div className="stat rev" style={{ "--rd": "180ms" } as React.CSSProperties}>
            <span className="muted">Unused balance</span>
            <button type="button" className="btn outline mt-3" onClick={() => setRefundOpen(true)}>
              Request refund
            </button>
          </div>
        </div>

        <div className="statement rev" style={{ "--rd": "240ms" } as React.CSSProperties}>
          {(activity.data ?? []).map((row, i) => (
            <div className="stmtrow" key={i}>
              <div className="min-w-0">
                <div className="ev">{row.event}</div>
                <div className="dt">{row.detail}</div>
              </div>
              <div className={cn("chg", row.change.startsWith("−") ? "chg-minus" : "chg-plus")}>
                {row.change}
              </div>
            </div>
          ))}
          {activity.isLoading && <GlassSkeleton rows={3} />}
          {activity.isError && (
            <p className="muted py-5">Couldn&rsquo;t load activity right now.</p>
          )}
          {activity.data?.length === 0 && (
            <EmptyState line="Nothing yet." sub="Ask your first question and it will appear here." />
          )}
        </div>
      </section>
      {refundOpen && <RefundModal answersLeft={left} onClose={() => setRefundOpen(false)} />}
    </AppShell>
  );
}
