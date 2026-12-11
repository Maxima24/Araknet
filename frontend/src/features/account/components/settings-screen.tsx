"use client";

import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { useChatsStore } from "@/features/chat/store";
import { useAppStore } from "@/stores/app-store";

/* Screen 11 — local preferences. */
export function SettingsScreen() {
  const router = useRouter();
  const clearAll = useChatsStore((s) => s.clearAll);
  const showToast = useAppStore((s) => s.showToast);

  return (
    <AppShell title="Settings">
      <section className="page">
        <div className="tiny">PREFERENCES</div>
        <h1>
          Make it <em>yours.</em>
        </h1>
        <div className="panel">
          <h3>Account</h3>
          <p>Manage your workspace and answer balance.</p>
          <button type="button" className="btn outline mt-4" onClick={() => router.push("/activity")}>
            View activity
          </button>
        </div>
        <div className="panel">
          <h3>Technical details</h3>
          <p>Receipts and reconciliation are available separately from the chat.</p>
          <button type="button" className="btn outline mt-4" onClick={() => router.push("/receipts")}>
            Open proof area
          </button>
        </div>
        <div className="panel">
          <h3>Demo controls</h3>
          <p>
            Clear this browser&rsquo;s conversations and start fresh. Your answer balance lives on the
            server and is not affected.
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
      </section>
    </AppShell>
  );
}
