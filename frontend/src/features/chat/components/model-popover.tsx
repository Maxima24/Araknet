"use client";

import { useEffect, useRef, useState } from "react";
import type { ModelChoice } from "@/lib/data/types";
import { cn } from "@/utils/cn";

interface ModelPopoverProps {
  models: ModelChoice[];
  value: string;
  onChange: (name: string) => void;
}

/* The composer's tune key: a small, neutral choice of who answers.
   Operator-provided display names only. Rendered only when a roster exists. */
export function ModelPopover({ models, value, onChange }: ModelPopoverProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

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

  const current = models.find((m) => m.name === value);

  return (
    <div className="tunewrap" ref={wrapRef}>
      <button
        type="button"
        className="smallbtn"
        aria-label="Model"
        aria-haspopup="true"
        aria-expanded={open}
        title="Model"
        onClick={() => setOpen((o) => !o)}
      >
        {"⚙"}
        {current ? ` ${current.label}` : ""}
      </button>
      {open && (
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
