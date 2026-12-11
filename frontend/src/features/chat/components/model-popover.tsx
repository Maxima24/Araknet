"use client";

import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import type { ModelChoice } from "@/lib/data/types";
import { useAppStore } from "@/stores/app-store";
import { cn } from "@/utils/cn";

interface ModelPopoverProps {
  models: ModelChoice[];
  value: string;
  onChange: (name: string) => void;
}

/* The composer's tune key. With a roster it offers the operator's display
   names; without one it stays a plain key that says so — no machinery. */
export function ModelPopover({ models, value, onChange }: ModelPopoverProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const showToast = useAppStore((s) => s.showToast);

  useEffect(() => {
    if (!open) return;
    const onDoc = (ev: MouseEvent) => {
      if (!wrapRef.current?.contains(ev.target as Node)) setOpen(false);
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") setOpen(false);
    };
    document.addEventListener("click", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="tunewrap" ref={wrapRef}>
      <button
        type="button"
        className="iconbtn"
        aria-label="Model"
        title="Model"
        aria-haspopup={models.length > 0}
        aria-expanded={open}
        onClick={() => {
          if (models.length === 0) showToast("Model choice isn't available right now.");
          else setOpen((o) => !o);
        }}
      >
        <SlidersHorizontal />
      </button>
      {open && models.length > 0 && (
        <div className="tunepop" role="menu">
          {models.map((m) => (
            <button
              key={m.name}
              type="button"
              role="menuitemradio"
              aria-checked={m.name === value}
              className={cn(m.name === value && "active")}
              onClick={() => {
                onChange(m.name);
                setOpen(false);
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
