"use client";

import { useEffect, useRef, useState } from "react";
import { btn, ghost, iconBtn } from "@/components/ui/buttons";
import { cn } from "@/utils/cn";

interface HeaderProps {
  /* The answers-left pill, provided by the account feature. */
  pill: React.ReactNode;
  onTopUp: () => void;
  onNewConversation: () => void;
  onProof: () => void;
  onCashOut: () => void;
}

export function Header({ pill, onTopUp, onNewConversation, onProof, onCashOut }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  /* Any outside click closes the menu; Escape closes it and hands focus back. */
  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = () => setMenuOpen(false);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        setMenuOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    document.addEventListener("click", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  function act(fn: () => void) {
    setMenuOpen(false);
    fn();
  }

  return (
    <header className="sticky top-0 z-[5] flex items-center gap-[10px] border-b border-line bg-bg px-4 py-[10px] max-[460px]:gap-2 max-[460px]:px-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="h-8 w-8 rounded-[9px] object-cover" src="/araknet-logo.jpeg" alt="Araknet logo" />
      <h1 className="m-0 text-[17px] font-bold tracking-[.3px] max-[460px]:hidden">
        Arak<span className="text-accent">net</span>
      </h1>
      <div className="flex-1" />
      {pill}
      <button type="button" className={btn} onClick={onTopUp}>
        Top up
      </button>
      <div className="relative">
        <button
          ref={menuBtnRef}
          type="button"
          className={cn(ghost, iconBtn)}
          aria-label="Menu"
          aria-haspopup="true"
          aria-expanded={menuOpen}
          onClick={(ev) => {
            ev.stopPropagation();
            setMenuOpen((open) => !open);
          }}
        >
          {"⋮"}
        </button>
        {menuOpen && (
          <div
            role="menu"
            className="absolute right-0 top-[calc(100%+6px)] z-10 min-w-[185px] rounded-xl border border-line bg-panel p-[6px] shadow-[0_10px_30px_rgba(0,0,0,.45)]"
          >
            <MenuItem onClick={() => act(onNewConversation)}>New conversation</MenuItem>
            <MenuItem onClick={() => act(onProof)}>Proof panel</MenuItem>
            <MenuItem onClick={() => act(onCashOut)}>Cash out</MenuItem>
          </div>
        )}
      </div>
    </header>
  );
}

function MenuItem({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className="block w-full rounded-lg border-0 bg-transparent px-3 py-[9px] text-left text-sm font-medium text-text hover:bg-me pointer-coarse:py-3"
    >
      {children}
    </button>
  );
}
