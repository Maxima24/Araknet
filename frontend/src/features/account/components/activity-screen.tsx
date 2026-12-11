"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { RefundModal } from "@/features/account/components/refund-modal";
import { useActivity, useBalance } from "@/features/account/hooks";
import { getUserId } from "@/features/chat/session";

/* Screen 07 — balance controls and the activity list, from the live ledger. */
export function ActivityScreen({ initialRefundOpen = false }: { initialRefundOpen?: boolean }) {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []);
  const { data: balance, isError: balanceFailed } = useBalance(userId);
  const activity = useActivity(userId);
  const [refundOpen, setRefundOpen] = useState(initialRefundOpen);

  const left = balance?.answersLeft ?? null;

  return (
    <AppShell title="Activity">
      <section className="page">
        <div className="tiny">YOUR ANSWERS</div>
        <h1>
          A little <em>perspective.</em>
        </h1>
        <p>Manage your answer balance and view your activity.</p>
        <div className="stats">
          <div className="stat">
            <span className="muted">Answers left</span>
            <strong>{left ?? (balanceFailed ? "—" : "…")}</strong>
          </div>
          <div className="stat">
            <span className="muted">Balance controls</span>
            <button type="button" className="btn outline mt-3" onClick={() => router.push("/packs")}>
              Add answers
            </button>
          </div>
          <div className="stat">
            <span className="muted">Unused balance</span>
            <button type="button" className="btn outline mt-3" onClick={() => setRefundOpen(true)}>
              Request refund
            </button>
          </div>
        </div>
        <div className="panel tablewrap">
          <table>
            <thead>
              <tr>
                <th>Activity</th>
                <th>Details</th>
                <th>Answers</th>
              </tr>
            </thead>
            <tbody>
              {(activity.data ?? []).map((row, i) => (
                <tr key={i}>
                  <td>{row.event}</td>
                  <td>{row.detail}</td>
                  <td>{row.change}</td>
                </tr>
              ))}
              {activity.isLoading && (
                <tr>
                  <td colSpan={3} className="muted">
                    Loading…
                  </td>
                </tr>
              )}
              {activity.isError && (
                <tr>
                  <td colSpan={3} className="muted">
                    Couldn&rsquo;t load activity right now.
                  </td>
                </tr>
              )}
              {activity.data?.length === 0 && (
                <tr>
                  <td colSpan={3} className="muted">
                    Nothing yet — ask your first question.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      {refundOpen && <RefundModal answersLeft={left} onClose={() => setRefundOpen(false)} />}
    </AppShell>
  );
}
