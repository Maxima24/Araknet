"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  Diamond,
  Layers,
  MessageSquare,
  MessageSquareText,
  MoreHorizontal,
  PanelLeft,
} from "lucide-react";
import { SpiderMark } from "@/components/ui/spider-mark";
import { useSoldByStore } from "@/features/account/referral";
import { useChatsStore } from "@/features/chat/store";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/utils/cn";

export function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const soldBy = useSoldByStore((s) => s.name); // the shop whose link brought this visitor
  const chats = useChatsStore((s) => s.chats);
  const activeId = useChatsStore((s) => s.activeId);
  const openChat = useChatsStore((s) => s.openChat);
  const toggleCollapsed = useAppStore((s) => s.toggleCollapsed);

  const go = (path: string) => {
    onNavigate();
    router.push(path);
  };

  /* A silk thread runs from the brand spider down to the active item. */
  const asideRef = useRef<HTMLElement>(null);
  const [threadTo, setThreadTo] = useState(0);
  useEffect(() => {
    const el = asideRef.current?.querySelector<HTMLElement>(".sidebtn.active");
    setThreadTo(el ? el.offsetTop + el.offsetHeight / 2 : 0);
  }, [pathname, activeId, chats.length]);

  const navActive = (path: string): boolean => {
    if (path === "/chat") return pathname === "/chat" && !activeId;
    if (path === "/chats") return pathname === "/chats" || (pathname === "/chat" && Boolean(activeId));
    return pathname === path;
  };

  return (
    <aside className={cn("sidebar", open && "open")} ref={asideRef}>
      {threadTo > 70 && (
        <span className="sidethread" style={{ height: threadTo - 62 }} aria-hidden="true">
          {/* a soft S-curve, bowed toward the content — silk, not a rule */}
          <svg viewBox="0 0 14 100" preserveAspectRatio="none">
            <path d="M7 0 C 1.5 26, 12.5 62, 7 100" vectorEffect="non-scaling-stroke" />
          </svg>
          <i className="junction" />
        </span>
      )}
      <div className="sidehead">
        <Link className="brand" href="/">
          <SpiderMark />
          <span>Araknet</span>
        </Link>
        <button type="button" className="collapsebtn" aria-label="Collapse sidebar" onClick={toggleCollapsed}>
          <PanelLeft size={17} />
        </button>
      </div>

      <button
        type="button"
        className={cn("sidebtn", navActive("/chat") && "active")}
        onClick={() => {
          openChat(null);
          go("/chat");
        }}
      >
        <span className="ico">
          <MessageSquare />
        </span>
        <span className="lbl">New Chat</span>
        <span className="keycap">⌘ K</span>
      </button>
      <button
        type="button"
        className={cn("sidebtn", navActive("/chats") && "active")}
        onClick={() => go("/chats")}
      >
        <span className="ico">
          <MessageSquareText />
        </span>
        <span className="lbl">Chats</span>
        {chats.length > 0 && <span className="countbadge">{chats.length}</span>}
      </button>
      <button
        type="button"
        className={cn("sidebtn", navActive("/packs") && "active")}
        onClick={() => go("/packs")}
      >
        <span className="ico">
          <Layers />
        </span>
        <span className="lbl">Answer Packs</span>
      </button>
      <button
        type="button"
        className={cn("sidebtn", navActive("/activity") && "active")}
        onClick={() => go("/activity")}
      >
        <span className="ico">
          <Activity />
        </span>
        <span className="lbl">Activity</span>
      </button>
      <button
        type="button"
        className={cn("sidebtn", navActive("/receipts") && "active")}
        onClick={() => go("/receipts")}
      >
        <span className="ico">
          <Diamond />
        </span>
        <span className="lbl">Proof &amp; Receipts</span>
      </button>

      <div className="sidecap">Recent chats</div>
      {chats.slice(0, 3).map((c) => (
        <button
          key={c.id}
          type="button"
          className={cn("sidebtn", pathname === "/chat" && activeId === c.id && "active")}
          onClick={() => {
            openChat(c.id);
            go("/chat");
          }}
        >
          <span className="ico">
            <MessageSquare size={16} />
          </span>
          <span className="lbl recent">{c.title}</span>
        </button>
      ))}
      {chats.length > 0 && (
        <button type="button" className="viewall" onClick={() => go("/chats")}>
          View all chats <ArrowRight size={14} />
        </button>
      )}

      <div className="usercard">
        <div className="uavatar">A</div>
        <div>
          <div className="uname">Araknet User</div>
          <div className="usub">{soldBy ? `Sold by ${soldBy}` : "Standard"}</div>
        </div>
        <button type="button" className="usermenu" aria-label="Account menu" onClick={() => go("/settings")}>
          <MoreHorizontal size={18} />
        </button>
      </div>
    </aside>
  );
}
