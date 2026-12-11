"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { useReveals } from "@/components/ui/motion";
import { WebCorner } from "@/components/ui/web-bg";
import { useChatsStore } from "@/features/chat/store";

/* Every conversation in this browser — an editorial index, all real. */
export function HistoryScreen() {
  const router = useRouter();
  const rootRef = useRef<HTMLElement>(null);
  useReveals(rootRef);
  const chats = useChatsStore((s) => s.chats);
  const openChat = useChatsStore((s) => s.openChat);
  const [query, setQuery] = useState("");

  const shown = chats.filter((c) => c.title.toLowerCase().includes(query.toLowerCase()));

  return (
    <AppShell title="Chats">
      <section className="page" ref={rootRef}>
        <WebCorner />
        <div className="tiny">YOUR WORKSPACE</div>
        <h1>
          Every <em>thought.</em>
        </h1>
        <p>Return to a conversation whenever you want.</p>
        <input
          className="search"
          placeholder="Search conversations…"
          aria-label="Search conversations"
          value={query}
          onChange={(ev) => setQuery(ev.target.value)}
        />
        <div className="chatlist">
          {shown.map((c, i) => {
            const answered = c.turns.filter((t) => t.state === "done").length;
            const messages = c.turns.length + answered;
            const day = new Date(c.turns[0]?.at ?? c.createdAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            });
            return (
              <button
                key={c.id}
                type="button"
                className="chatrow rev"
                style={{ "--rd": `${Math.min(i, 6) * 70}ms` } as React.CSSProperties}
                onClick={() => {
                  openChat(c.id);
                  router.push("/chat");
                }}
              >
                <span className="cl-title">{c.title}</span>
                <span className="cl-meta">
                  {messages} message{messages === 1 ? "" : "s"} · {day} · Open ↗
                </span>
              </button>
            );
          })}
          {shown.length === 0 && (
            <EmptyState
              line={chats.length === 0 ? "Nothing here yet." : "No matching conversations."}
              sub={
                chats.length === 0
                  ? "Every thought you follow will gather here."
                  : "Try a different search."
              }
            />
          )}
        </div>
      </section>
    </AppShell>
  );
}
