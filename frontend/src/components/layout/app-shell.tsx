"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Menu } from "lucide-react";
import { Sidebar } from "@/components/layout/sidebar";
import { Cobweb, SpiderGhost } from "@/components/ui/web-bg";
import { Toast } from "@/components/ui/toast";
import { BalancePill } from "@/features/account/components/balance-pill";
import { useStarterAnswers } from "@/features/account/hooks";
import { useReferral } from "@/features/account/referral";
import { getUserId } from "@/features/chat/session";
import { useChatsStore } from "@/features/chat/store";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/utils/cn";

interface AppShellProps {
  title: string;
  /* Replaces the plain title in the top bar (the conversation header). */
  headerLeft?: React.ReactNode;
  children: React.ReactNode;
}

/* The application frame from the references: sidebar + main column with the
   top bar (answers pill + bell). ⌘K starts a new chat from anywhere. */
export function AppShell({ title, headerLeft, children }: AppShellProps) {
  const router = useRouter();
  const [sideOpen, setSideOpen] = useState(false);
  const load = useChatsStore((s) => s.load);
  const openChat = useChatsStore((s) => s.openChat);
  const collapsed = useAppStore((s) => s.collapsed);
  const unread = useAppStore((s) => s.unread);
  const clearUnread = useAppStore((s) => s.clearUnread);

  useEffect(() => load(), [load]);

  /* a brand-new visitor's starter answers, asked for once */
  const [userId, setUserId] = useState("");
  useEffect(() => setUserId(getUserId()), []);
  useStarterAnswers(userId);
  useReferral(userId); // a shop's code, sent before the first question

  /* ⌘K / Ctrl+K: jump to a fresh chat with the composer focused. */
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "k") {
        ev.preventDefault();
        openChat(null);
        router.push("/chat");
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openChat, router]);

  /* brand ambience varies per page, so the web never looks tiled */
  const pathname = usePathname();
  const seed = pathname.split("").reduce((a, c) => a + c.charCodeAt(0), 0);

  return (
    <div className={cn("app", collapsed && "collapsed")}>
      <Sidebar open={sideOpen} onNavigate={() => setSideOpen(false)} />
      <main className="main">
        <SpiderGhost />
        <Cobweb corner={seed % 2 ? "bl" : "br"} variant={(seed % 3) as 0 | 1 | 2} />
        <header className="top">
          <div className="topleft">
            <button
              type="button"
              className="roundbtn mobilemenu"
              aria-label="Menu"
              onClick={() => setSideOpen((o) => !o)}
            >
              <Menu />
            </button>
            {headerLeft ?? <h3>{title}</h3>}
          </div>
          <div className="topright">
            <BalancePill />
            <button
              type="button"
              className="roundbtn bellbtn"
              aria-label={unread > 0 ? `${unread} new receipts` : "Notifications"}
              onClick={() => {
                clearUnread();
                router.push("/receipts");
              }}
            >
              <Bell />
              {unread > 0 && <span className="belldot">{unread}</span>}
            </button>
          </div>
        </header>
        {children}
      </main>
      <Toast />
    </div>
  );
}
