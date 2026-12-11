"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { useReveals } from "@/components/ui/motion";
import { WebCorner } from "@/components/ui/web-bg";
import { useChatsStore } from "@/features/chat/store";
import { useAppStore } from "@/stores/app-store";

/* Local preferences — a quiet column. */
export function SettingsScreen() {
  const router = useRouter();
  const rootRef = useRef<HTMLElement>(null);
  useReveals(rootRef);
  const clearAll = useChatsStore((s) => s.clearAll);
  const showToast = useAppStore((s) => s.showToast);

  return (
    <AppShell title="Settings">
      <section className="page" ref={rootRef}>
        <WebCorner />
        <div className="tiny">PREFERENCES</div>
        <h1>
          Make it <em>yours.</em>
        </h1>
        <div className="quiet">
          <div className="quietrow rev">
            <h3>Account</h3>
            <p>Manage your workspace and answer balance.</p>
            <button type="button" className="btn outline mt-4" onClick={() => router.push("/activity")}>
              View activity
            </button>
          </div>
          <div className="quietrow rev" style={{ "--rd": "90ms" } as React.CSSProperties}>
            <h3>Technical details</h3>
            <p>Receipts and reconciliation are available separately from the chat.</p>
            <button type="button" className="btn outline mt-4" onClick={() => router.push("/receipts")}>
              Open proof area
            </button>
          </div>
          <div className="quietrow rev" style={{ "--rd": "180ms" } as React.CSSProperties}>
            <h3>Demo controls</h3>
            <p>
              Clear this browser&rsquo;s conversations and start fresh. Your answer balance lives on
              the server and is not affected.
            </p>
            <button
              type="button"
              className="btn outline mt-4"
              onClick={() => {
                clearAll();
                showToast("Local conversations cleared.");
              }}
            >
              Clear local conversations
            </button>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
