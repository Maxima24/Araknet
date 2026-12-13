"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

/* The panel's width: a silk strand on its inner edge to drag, arrows to
   nudge, a double-click to put it back. The chosen width is remembered;
   the conversation always keeps room to be read. */

const KEY = "araknetViewerWidth";
const MIN = 360; // narrower than this and a page stops being readable
const CONVERSATION_MIN = 420; // the chat beside it never gets less than this
const MAX_SHARE = 0.7; // and the panel never takes more of the window than this
const GUTTER = 22; // the docked panel's outer margin (.viewer)
const STEP = 24;
const BIG_STEP = 96;

interface Bounds {
  min: number;
  max: number;
  def: number; // the width it opens at when nothing is remembered
  full: number; // the width when expanded over the whole chat area
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function readStored(): number | null {
  try {
    const n = Number(localStorage.getItem(KEY));
    return Number.isFinite(n) && n >= MIN && n <= 4000 ? n : null;
  } catch {
    return null;
  }
}

function writeStored(w: number | null) {
  try {
    if (w === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(Math.round(w)));
  } catch {
    /* storage blocked: the width just isn't remembered */
  }
}

/* Mirrors the CSS defaults (.viewer): docked beside the chat above 1100px,
   floating over it down to 620px, a full sheet below (no handle there). */
function measure(panel: HTMLElement): Bounds | null {
  if (window.matchMedia("(max-width: 620px)").matches) return null;
  const host = panel.parentElement;
  if (!host) return null;
  const vw = window.innerWidth;
  const floating = window.matchMedia("(max-width: 1100px)").matches;
  const hostWidth = host.clientWidth;
  if (floating) {
    const opens = Math.min(640, vw * 0.94);
    // floating over the chat, it may always be as wide as it used to open
    const max = Math.max(MIN, opens, Math.min(vw * MAX_SHARE, vw - CONVERSATION_MIN));
    const full = Math.max(MIN, vw - host.getBoundingClientRect().left);
    return { min: MIN, max: Math.round(max), def: Math.round(clamp(opens, MIN, max)), full: Math.round(full) };
  }
  const max = Math.max(MIN, Math.min(vw * MAX_SHARE, hostWidth - GUTTER - CONVERSATION_MIN));
  const opens = clamp(hostWidth * 0.46, 380, 720);
  const full = Math.max(MIN, hostWidth - 2 * GUTTER);
  return { min: MIN, max: Math.round(max), def: Math.round(clamp(opens, MIN, max)), full: Math.round(full) };
}

export function PanelSizer({ panel, expanded }: { panel: HTMLElement | null; expanded: boolean }) {
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const [stored, setStored] = useState<number | null>(null);
  const [live, setLive] = useState<number | null>(null); // while dragging
  const liveRef = useRef<number | null>(null);
  const drag = useRef<{ x: number; w: number } | null>(null);
  const follow = (w: number | null) => {
    liveRef.current = w;
    setLive(w);
  };

  const width = bounds ? Math.round(clamp(live ?? stored ?? bounds.def, bounds.min, bounds.max)) : null;

  useLayoutEffect(() => {
    setStored(readStored());
    if (!panel) return;
    const update = () => setBounds(measure(panel));
    update();
    const ro = new ResizeObserver(update);
    if (panel.parentElement) ro.observe(panel.parentElement);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [panel]);

  /* the width is a CSS variable on the panel; the phone sheet ignores it */
  useLayoutEffect(() => {
    if (!panel) return;
    const w = !bounds ? null : expanded ? bounds.full : width;
    if (w === null) panel.style.removeProperty("--vw-width");
    else panel.style.setProperty("--vw-width", `${w}px`);
  }, [panel, bounds, width, expanded]);

  /* closed mid-drag: undo the page-wide drag state */
  useEffect(
    () => () => {
      panel?.removeAttribute("data-resizing");
      document.documentElement.removeAttribute("data-vw-resizing");
    },
    [panel],
  );

  function startDrag(ev: React.PointerEvent<HTMLDivElement>) {
    if (ev.button !== 0 || width === null) return;
    ev.preventDefault();
    ev.currentTarget.setPointerCapture(ev.pointerId);
    drag.current = { x: ev.clientX, w: width };
    follow(width);
    // frames under the pointer would swallow the drag; text would get selected
    panel?.setAttribute("data-resizing", "");
    document.documentElement.setAttribute("data-vw-resizing", "");
  }

  function moveDrag(ev: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || !bounds) return;
    // the handle is on the left edge: moving left widens the panel
    follow(clamp(d.w + (d.x - ev.clientX), bounds.min, bounds.max));
  }

  function endDrag() {
    if (!drag.current) return;
    drag.current = null;
    panel?.removeAttribute("data-resizing");
    document.documentElement.removeAttribute("data-vw-resizing");
    const w = liveRef.current;
    follow(null);
    if (w !== null) {
      setStored(w);
      writeStored(w);
    }
  }

  function nudge(by: number) {
    if (!bounds || width === null) return;
    const w = clamp(width + by, bounds.min, bounds.max);
    setStored(w);
    writeStored(w);
  }

  function reset() {
    setStored(null);
    writeStored(null);
  }

  if (!bounds || width === null || expanded) return null;

  return (
    <div
      className="vw-sizer"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize panel"
      aria-valuemin={bounds.min}
      aria-valuemax={bounds.max}
      aria-valuenow={width}
      aria-valuetext={`${width} pixels wide`}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onDoubleClick={reset}
      onKeyDown={(ev) => {
        const by = ev.shiftKey ? BIG_STEP : STEP;
        if (ev.key === "ArrowLeft") nudge(by);
        else if (ev.key === "ArrowRight") nudge(-by);
        else if (ev.key === "Home") nudge(-Infinity);
        else if (ev.key === "End") nudge(Infinity);
        else if (ev.key === "Enter") reset();
        else return;
        ev.preventDefault();
      }}
    >
      {/* a strand of silk, slack along the edge — it tightens and glows in hand */}
      <svg className="vw-strand" viewBox="0 0 14 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M10 0 C 3 30, 3 70, 10 100" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="vw-dew" aria-hidden="true" />
    </div>
  );
}
