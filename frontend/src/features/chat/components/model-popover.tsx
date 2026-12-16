"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Zap } from "lucide-react";
import { priceOfAnswers, usdOfAnswers, useCurrency } from "@/features/account/currency";
import { answersText } from "@/features/chat/models";
import type { ModelChoice } from "@/lib/data/types";
import { cn } from "@/utils/cn";

interface ModelPopoverProps {
  models: ModelChoice[];
  value: string;
  onChange: (name: string) => void;
  /* the live balance, when known: prices it can't cover read as short */
  have: number | null;
}

/* A curl of silk: the quiet mark for a model that thinks before it answers. */
function ThinkMark() {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path
        d="M6.3 6.2c.5-.3 1 .3.7.8-.5.8-1.9.6-2.1-.4-.3-1.4 1.3-2.4 2.6-1.9 1.7.6 1.9 3 .5 4.1-1.8 1.4-4.6.6-5.1-1.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

/* Everyday models cost one or two answers; the top models cost more. */
const GROUPS = [
  { label: "Everyday", fits: (price: number) => price <= 2 },
  { label: "Top models", fits: (price: number) => price >= 3 },
] as const;

/* The composer's model chip: what you're asking with and what it costs, in
   plain sight ("Quick · 1 answer"). It opens the full roster — each model
   with its description, its price in answers, and roughly what that is in
   the visitor's currency and in US dollars. With no roster it is just the price. */
export function ModelPopover({ models, value, onChange, have }: ModelPopoverProps) {
  const [open, setOpen] = useState(false);
  /* the room above the chip, below the top bar: a long roster scrolls inside it */
  const [room, setRoom] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const chipRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const current = models.find((m) => m.name === value) ?? null;
  const short = (price: number) => have !== null && have < price;
  const code = useCurrency();

  useEffect(() => {
    if (!open) return;
    const onDoc = (ev: MouseEvent) => {
      if (!wrapRef.current?.contains(ev.target as Node)) setOpen(false);
    };
    document.addEventListener("click", onDoc);
    // on a phone the roster rises from the composer's top edge, elsewhere from the chip
    const phone = matchMedia("(max-width: 620px)").matches;
    const anchor = phone ? chipRef.current?.closest(".composer") : chipRef.current;
    const anchorTop = anchor?.getBoundingClientRect().top ?? 0;
    const barBottom = document.querySelector(".top")?.getBoundingClientRect().bottom ?? 0;
    setRoom(Math.round(anchorTop - barBottom - 24));
    // land on the current choice so arrows start from where you are
    const items = listRef.current?.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]");
    const checked = listRef.current?.querySelector<HTMLButtonElement>("[aria-checked=true]");
    (checked ?? items?.[0])?.focus();
    return () => document.removeEventListener("click", onDoc);
  }, [open]);

  function onMenuKey(ev: React.KeyboardEvent) {
    const items = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]") ?? []);
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const go = (i: number) => items[(i + items.length) % items.length]?.focus();
    if (ev.key === "ArrowDown") go(at + 1);
    else if (ev.key === "ArrowUp") go(at - 1);
    else if (ev.key === "Home") go(0);
    else if (ev.key === "End") go(items.length - 1);
    else if (ev.key === "Escape") {
      setOpen(false);
      chipRef.current?.focus();
    } else if (ev.key === "Tab") setOpen(false);
    else return;
    if (ev.key !== "Tab") {
      ev.preventDefault();
      ev.stopPropagation(); // Esc here closes the menu, not the side panel
    }
  }

  if (!current) {
    return (
      <span className="costchip">
        <Zap /> {answersText(1)}
      </span>
    );
  }

  return (
    <div className="tunewrap modelpick" ref={wrapRef}>
      <button
        ref={chipRef}
        type="button"
        className={cn("modelchip", short(current.price) && "short")}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Model: ${current.label}, ${answersText(current.price)} per reply. Change model`}
        onClick={() => setOpen((o) => !o)}
      >
        <Zap className="mc-zap" aria-hidden="true" />
        <span className="mc-label">{current.label}</span>
        <span className="mc-dot" aria-hidden="true" />
        <span className="mc-price">
          {current.price}
          <span className="mc-unit"> {current.price === 1 ? "answer" : "answers"}</span>
        </span>
        <ChevronDown className="mc-caret" aria-hidden="true" />
      </button>
      {open && (
        <div
          className="modelpop"
          role="menu"
          aria-label="Choose a model"
          ref={listRef}
          onKeyDown={onMenuKey}
          style={room ? ({ "--pop-room": `${Math.max(220, room)}px` } as React.CSSProperties) : undefined}
        >
          <div className="mp-head">
            <span>Choose a model</span>
            {have !== null && <span className="mp-have">You have {answersText(have)}</span>}
          </div>
          {GROUPS.map((g) => {
            const list = models.filter((m) => g.fits(m.price));
            if (list.length === 0) return null;
            return (
              <div role="group" aria-label={g.label} className="mp-group" key={g.label}>
                <div className="mp-cap" aria-hidden="true">
                  {g.label}
                </div>
                {list.map((m) => (
                  <button
                    key={m.name}
                    type="button"
                    role="menuitemradio"
                    aria-checked={m.name === value}
                    className="mp-item"
                    onClick={() => {
                      onChange(m.name);
                      setOpen(false);
                      chipRef.current?.focus();
                    }}
                  >
                    <span className="mp-radio" aria-hidden="true" />
                    <span className="mp-main">
                      <span className="mp-top">
                        <b>{m.label}</b>
                        {m.thinking && (
                          <span className="mp-think">
                            <ThinkMark /> thinks first
                          </span>
                        )}
                      </span>
                      {m.description && <span className="mp-desc">{m.description}</span>}
                    </span>
                    <span className={cn("mp-price", short(m.price) && "short")}>
                      {m.price}
                      <small>{m.price === 1 ? "answer" : "answers"}</small>
                      <span className="mp-money">≈ {priceOfAnswers(code, m.price)}</span>
                      <span className="mp-usd">{usdOfAnswers(m.price)}</span>
                    </span>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
