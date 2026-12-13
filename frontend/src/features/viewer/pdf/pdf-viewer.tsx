"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ChevronDown, ChevronUp, Minus, MoveHorizontal, Plus } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { CSS_UNITS, type PdfJs } from "@/features/viewer/pdf/pdfjs";
import { SheetController, type LinkTarget } from "@/features/viewer/pdf/sheets";
import { useViewerStore } from "@/features/viewer/store";

/* a page's size at 100% zoom, in CSS pixels */
export interface PageSize {
  w: number;
  h: number;
}

const ZOOMS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5];
const MIN_ZOOM = ZOOMS[0];
const MAX_ZOOM = ZOOMS[ZOOMS.length - 1];
const PAD_X = 16; // .pdf-pages side padding
const READ_LINE = 0.25; // the page crossing this share of the view is "the page you're on"

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/* the width most pages share: fit-to-width follows the body of the document,
   not a lone landscape table or an odd-sized cover */
function commonWidth(sizes: PageSize[]): number {
  const counts = new Map<number, number>();
  let best = sizes[0]?.w ?? 612 * CSS_UNITS;
  let bestN = 0;
  for (const s of sizes) {
    const w = Math.round(s.w);
    const n = (counts.get(w) ?? 0) + 1;
    counts.set(w, n);
    if (n > bestN) {
      bestN = n;
      best = s.w;
    }
  }
  return best;
}

/* the index of the last shell whose top is at or above y */
function pageAt(shells: HTMLElement[], y: number): number {
  let lo = 0;
  let hi = shells.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (shells[mid].offsetTop <= y) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

interface Anchor {
  index: number;
  frac: number; // how far down that page the top of the view sits
  x: number; // horizontal centre, as a share of the scroll width
  atTop: boolean;
}

export function PdfViewer({ pdfjs, doc, first }: { pdfjs: PdfJs; doc: PDFDocumentProxy; first: PageSize }) {
  const count = doc.numPages;
  const [sizes, setSizes] = useState<PageSize[]>(() => Array.from({ length: count }, () => first));
  const [zoom, setZoom] = useState<{ fit: boolean; value: number }>({ fit: true, value: 1 });
  const [innerWidth, setInnerWidth] = useState(0);
  const [page, setPage] = useState(0);
  const [draft, setDraft] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const shellsRef = useRef<HTMLElement[]>([]);
  const ctlRef = useRef<SheetController | null>(null);
  const anchorRef = useRef<Anchor>({ index: 0, frac: 0, x: 0.5, atTop: true });

  const fitWidth = useMemo(() => commonWidth(sizes), [sizes]);
  const fitValue = innerWidth ? clamp((innerWidth - 2 * PAD_X) / fitWidth, MIN_ZOOM, MAX_ZOOM) : 1;
  const value = zoom.fit ? Math.round(fitValue * 1000) / 1000 : zoom.value;

  /* every page's real size, fetched quietly after the first one is up; most
     documents are uniform and this changes nothing */
  useEffect(() => {
    let stop = false;
    void (async () => {
      const out: PageSize[] = [];
      for (let i = 1; i <= count; i++) {
        const p = await doc.getPage(i);
        if (stop) return;
        const v = p.getViewport({ scale: CSS_UNITS });
        out.push({ w: v.width, h: v.height });
      }
      if (out.some((s) => Math.abs(s.w - first.w) > 0.5 || Math.abs(s.h - first.h) > 0.5)) setSizes(out);
    })().catch(() => {
      /* a page that won't parse keeps the first page's size */
    });
    return () => {
      stop = true;
    };
  }, [doc, count, first]);

  /* the drawing machinery lives outside React; it only needs the shells */
  const goToRef = useRef<(t: LinkTarget) => void>(() => {});
  const scaleRef = useRef(value * CSS_UNITS);
  scaleRef.current = value * CSS_UNITS;
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const ctl = new SheetController(pdfjs, doc, {
      openExternal: (url) => useViewerStore.getState().openUrl(url),
      goTo: (t) => goToRef.current(t),
    });
    ctl.attach(scroller, shellsRef.current.slice(0, count), scaleRef.current);
    ctlRef.current = ctl;
    return () => {
      ctl.destroy();
      ctlRef.current = null;
    };
  }, [pdfjs, doc, count]); // once per document; zoom goes through setScale below

  useEffect(() => {
    ctlRef.current?.setScale(value * CSS_UNITS);
  }, [value]);

  /* fit-to-width follows the panel: a drag, an expand, a window resize */
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setInnerWidth(el.clientWidth));
    ro.observe(el);
    setInnerWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  /* where the reader is, kept current as they scroll */
  const measure = useCallback(() => {
    const el = scrollerRef.current;
    const shells = shellsRef.current;
    if (!el || !shells.length) return;
    const top = el.scrollTop;
    const i = pageAt(shells, top);
    const shell = shells[i];
    anchorRef.current = {
      index: i,
      frac: shell.offsetHeight ? (top - shell.offsetTop) / shell.offsetHeight : 0,
      x: el.scrollWidth ? (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth : 0.5,
      atTop: top <= 0,
    };
    const atEnd = top + el.clientHeight >= el.scrollHeight - 2;
    setPage(atEnd ? shells.length - 1 : pageAt(shells, top + el.clientHeight * READ_LINE));
  }, []);

  /* zoom or page sizes changed: keep the same spot of the same page in view */
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    const a = anchorRef.current;
    const shell = shellsRef.current[a.index];
    if (!el || !shell) return;
    el.scrollTop = a.atTop ? 0 : shell.offsetTop + a.frac * shell.offsetHeight;
    el.scrollLeft = Math.max(0, a.x * el.scrollWidth - el.clientWidth / 2);
  }, [value, sizes]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", onScroll);
    };
  }, [measure]);

  const goTo = useCallback(async (t: LinkTarget) => {
    const el = scrollerRef.current;
    const index = clamp(t.index, 0, shellsRef.current.length - 1);
    const shell = shellsRef.current[index];
    if (!el || !shell) return;
    const off = (await ctlRef.current?.offsetOf({ ...t, index })) ?? 0;
    el.scrollTo({ top: shell.offsetTop + off - (off ? 8 : 12), left: el.scrollLeft });
  }, []);
  goToRef.current = (t) => void goTo(t);

  const zoomTo = (v: number) => setZoom({ fit: false, value: clamp(Math.round(v * 1000) / 1000, MIN_ZOOM, MAX_ZOOM) });
  const zoomIn = () => zoomTo(ZOOMS.find((z) => z > value * 1.01) ?? MAX_ZOOM);
  const zoomOut = () => zoomTo([...ZOOMS].reverse().find((z) => z < value * 0.99) ?? MIN_ZOOM);
  const fit = () => setZoom((z) => ({ ...z, fit: true }));
  const step = (d: number) => void goTo({ index: page + d });

  /* keys, whenever focus is anywhere in this panel (not while typing) */
  const keysRef = useRef<(ev: KeyboardEvent) => void>(() => {});
  keysRef.current = (ev) => {
    const target = ev.target as HTMLElement | null;
    const panel = rootRef.current?.closest(".viewer");
    if (!panel || !target || !panel.contains(target)) return;
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (target.closest("input, textarea, select, [contenteditable='true']")) return;
    if (ev.key === "PageDown") step(1);
    else if (ev.key === "PageUp") step(-1);
    else if (ev.key === "+" || ev.key === "=") zoomIn();
    else if (ev.key === "-" || ev.key === "_") zoomOut();
    else if (ev.key === "0") fit();
    else return;
    ev.preventDefault();
  };
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => keysRef.current(ev);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  function commitDraft() {
    if (draft === null) return;
    const n = parseInt(draft, 10);
    setDraft(null);
    if (Number.isFinite(n)) void goTo({ index: clamp(n, 1, count) - 1 });
  }

  /* the shells: fixed sizes from the start, drawn into as they come near */
  const shells = useMemo(
    () =>
      sizes.map((s, i) => (
        <div
          key={i}
          className="pdf-page"
          data-index={i}
          ref={(el) => {
            if (el) shellsRef.current[i] = el;
          }}
          style={{ width: `calc(var(--zoom) * ${s.w}px)`, height: `calc(var(--zoom) * ${s.h}px)` }}
        />
      )),
    [sizes],
  );

  const pct = Math.round(value * 100);

  return (
    <div className="pdf" ref={rootRef}>
      <div className="pdf-bar" role="toolbar" aria-label="Document controls">
        <div className="pdf-pager">
          <button type="button" className="pdf-btn" aria-label="Previous page" title="Previous page (Page Up)" disabled={page <= 0} onClick={() => step(-1)}>
            <ChevronUp />
          </button>
          <input
            className="pdf-pagenum"
            inputMode="numeric"
            enterKeyHint="go"
            aria-label={`Page number, of ${count}`}
            value={draft ?? String(page + 1)}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setDraft(e.currentTarget.value.replace(/\D/g, "").slice(0, 5))}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commitDraft();
                e.currentTarget.blur();
              } else if (e.key === "Escape") {
                e.preventDefault(); // Esc here only abandons the edit
                e.stopPropagation();
                setDraft(null);
                e.currentTarget.blur();
              }
            }}
          />
          <span className="pdf-of">/ {count}</span>
          <button type="button" className="pdf-btn" aria-label="Next page" title="Next page (Page Down)" disabled={page >= count - 1} onClick={() => step(1)}>
            <ChevronDown />
          </button>
        </div>
        <div className="pdf-zoom">
          <button type="button" className="pdf-btn" aria-label="Zoom out" title="Zoom out (−)" disabled={value <= MIN_ZOOM} onClick={zoomOut}>
            <Minus />
          </button>
          <span className="pdf-pct" aria-live="polite">
            {pct}%
          </span>
          <button type="button" className="pdf-btn" aria-label="Zoom in" title="Zoom in (+)" disabled={value >= MAX_ZOOM} onClick={zoomIn}>
            <Plus />
          </button>
          <button type="button" className="pdf-fit" aria-pressed={zoom.fit} title="Fit to width (0)" onClick={fit}>
            <MoveHorizontal /> <span>Fit width</span>
          </button>
        </div>
      </div>
      <div
        className="pdf-scroll"
        ref={scrollerRef}
        tabIndex={0}
        role="document"
        aria-label={`PDF, ${count} page${count === 1 ? "" : "s"}`}
      >
        <div className="pdf-pages" style={{ "--zoom": value, "--scale-factor": value * CSS_UNITS } as CSSProperties}>
          {shells}
        </div>
      </div>
    </div>
  );
}
