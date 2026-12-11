"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { SpiderMark } from "@/components/ui/spider-mark";
import { useChatsStore } from "@/features/chat/store";
import { cn } from "@/utils/cn";

const NAVS = [
  { path: "/chat", ico: "＋", name: "New chat" },
  { path: "/chats", ico: "▤", name: "Chats" },
  { path: "/packs", ico: "▱", name: "Answer packs" },
  { path: "/activity", ico: "⌁", name: "Activity" },
] as const;

export function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const chats = useChatsStore((s) => s.chats);
  const activeId = useChatsStore((s) => s.activeId);
  const openChat = useChatsStore((s) => s.openChat);

  const go = (path: string) => {
    onNavigate();
    router.push(path);
  };

  function navActive(path: string): boolean {
    if (path === "/chat") return pathname === "/chat" && !activeId;
    if (path === "/chats") return pathname === "/chats" || (pathname === "/chat" && Boolean(activeId));
    return pathname === path;
  }

  return (
    <aside className={cn("sidebar", open && "open")}>
      <Link className="brand" href="/">
        <SpiderMark />
        <span>Araknet</span>
      </Link>
      {NAVS.map((n) => (
        <button
          key={n.name}
          type="button"
          className={cn("sidebtn", navActive(n.path) && "active")}
          onClick={() => {
            if (n.path === "/chat") openChat(null);
            go(n.path);
          }}
        >
          <span className="ico">{n.ico}</span>
          {n.name}
        </button>
      ))}
      <div className="sidecap">RECENT CHATS</div>
      {chats.slice(0, 5).map((c) => (
        <button
          key={c.id}
          type="button"
          className={cn("sidebtn recent", pathname === "/chat" && activeId === c.id && "active")}
          onClick={() => {
            openChat(c.id);
            go("/chat");
          }}
        >
          {c.title}
        </button>
      ))}
      <div className="sidebottom">
        <button type="button" className="sidebtn" onClick={() => go("/settings")}>
          <span className="ico">{"⚙"}</span>Settings
        </button>
        <button type="button" className="sidebtn" onClick={() => go("/")}>
          <span className="ico">{"↖"}</span>Back to website
        </button>
      </div>
    </aside>
  );
}
