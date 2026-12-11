"use client";

import { useEffect, useState } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { Toast } from "@/components/ui/toast";
import { BalancePill } from "@/features/account/components/balance-pill";
import { useChatsStore } from "@/features/chat/store";

/* The application frame from the prototype: sidebar + main column with the
   top bar (mobile menu, page title, answers-left pill). */
export function AppShell({ title, children }: { title: string; children: React.ReactNode }) {
  const [sideOpen, setSideOpen] = useState(false);
  const load = useChatsStore((s) => s.load);
  useEffect(() => load(), [load]);

  return (
    <div className="app">
      <Sidebar open={sideOpen} onNavigate={() => setSideOpen(false)} />
      <main className="main">
        <header className="top">
          <div className="flex min-w-0 items-center gap-[10px]">
            <button
              type="button"
              className="smallbtn mobilemenu"
              aria-label="Menu"
              onClick={() => setSideOpen((o) => !o)}
            >
              {"☰"}
            </button>
            <h3>{title}</h3>
          </div>
          <BalancePill />
        </header>
        {children}
      </main>
      <Toast />
    </div>
  );
}
