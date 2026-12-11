"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { useChatsStore } from "@/features/chat/store";

/* Screen 04 — every conversation in this browser. */
export function HistoryScreen() {
  const router = useRouter();
  const chats = useChatsStore((s) => s.chats);
  const openChat = useChatsStore((s) => s.openChat);
  const [query, setQuery] = useState("");

  const shown = chats.filter((c) => c.title.toLowerCase().includes(query.toLowerCase()));

  return (
    <AppShell title="Chats">
      <section className="page">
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
        <div className="history">
          {shown.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                openChat(c.id);
                router.push("/chat");
              }}
            >
              <span>{c.title}</span>
              <span className="muted">Open ↗</span>
            </button>
          ))}
          {shown.length === 0 && <p>No matching conversations.</p>}
        </div>
      </section>
    </AppShell>
  );
}
