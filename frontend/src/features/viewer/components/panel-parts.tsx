"use client";

import { ArrowUpRight, ChevronLeft, ChevronRight, Maximize2, Minimize2, X } from "lucide-react";
import { BrokenThread } from "@/components/ui/broken-thread";
import { useViewerStore } from "@/features/viewer/store";
import { errorClass, errorStatus } from "@/lib/data/araknet/client";

/* The panel's header: its own back/forward, where this came from, expand,
   close — then the title, then the tools for this kind of thing. */
export function PanelHead({
  kicker,
  title,
  tools,
  lead,
}: {
  kicker: React.ReactNode;
  title: React.ReactNode;
  tools?: React.ReactNode;
  lead?: React.ReactNode; // more buttons after back/forward (a page's reload)
}) {
  const canBack = useViewerStore((s) => s.index > 0);
  const canForward = useViewerStore((s) => s.index < s.stack.length - 1);
  const back = useViewerStore((s) => s.back);
  const forward = useViewerStore((s) => s.forward);
  const close = useViewerStore((s) => s.close);
  const expanded = useViewerStore((s) => s.expanded);
  const setExpanded = useViewerStore((s) => s.setExpanded);
  return (
    <header className="vw-head">
      <div className="vw-bar">
        <div className="vw-nav">
          <button type="button" className="vw-btn" aria-label="Back" title="Back" disabled={!canBack} onClick={back}>
            <ChevronLeft />
          </button>
          <button
            type="button"
            className="vw-btn"
            aria-label="Forward"
            title="Forward"
            disabled={!canForward}
            onClick={forward}
          >
            <ChevronRight />
          </button>
          {lead}
        </div>
        <div className="vw-source">{kicker}</div>
        <button
          type="button"
          className="vw-btn vw-expand"
          aria-label={expanded ? "Shrink back" : "Expand"}
          aria-pressed={expanded}
          title={`${expanded ? "Shrink back" : "Expand"} (${shortcutLabel()})`}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <Minimize2 /> : <Maximize2 />}
        </button>
        <button type="button" className="vw-btn vw-close" aria-label="Close panel" title="Close (Esc)" onClick={close}>
          <X />
        </button>
      </div>
      <h2 className="vw-title">{title}</h2>
      {tools && <div className="vw-tools">{tools}</div>}
    </header>
  );
}

/* ⌘⇧E on a Mac, Ctrl+Shift+E elsewhere */
function shortcutLabel(): string {
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  return mac ? "\u2318\u21e7E" : "Ctrl+Shift+E";
}

/* "Open original" — always a real new tab, never a navigation away. */
export function OpenOriginal({ url, className = "vw-act" }: { url: string; className?: string }) {
  return (
    <a className={className} href={url} target="_blank" rel="noopener noreferrer">
      <ArrowUpRight /> Open original
    </a>
  );
}

/* Loading: a reading-shaped shimmer, only while we genuinely wait. */
export function ReaderSkeleton() {
  return (
    <div className="vw-skel" role="status" aria-label="Opening the page">
      <div className="skelrow vw-skel-kicker" />
      <div className="skelrow vw-skel-title" />
      <div className="skelrow vw-skel-title short" />
      <div className="vw-skel-gap" />
      {[96, 88, 93, 71, 0, 90, 95, 84, 62].map((w, i) =>
        w ? <div key={i} className="skelrow" style={{ width: `${w}%` }} /> : <div key={i} className="vw-skel-gap" />,
      )}
    </div>
  );
}

/* Failure, in our voice — and the way out is always one tap away. */
export function ViewerError({
  error,
  url,
  what = "page",
  onRetry,
  blocked = false,
  onShowHere,
}: {
  error: unknown;
  url: string;
  what?: "page" | "document";
  onRetry?: () => void;
  /** the site refuses both our reader and being shown inside other apps */
  blocked?: boolean;
  /** the site turned our reader away; the person's own browser may still be shown it */
  onShowHere?: () => void;
}) {
  const status = errorStatus(error);
  if (onShowHere)
    return (
      <div className="vw-error" role="alert">
        <BrokenThread className="vw-error-glyph" />
        <p className="vw-error-line">This site won&rsquo;t let Araknet read it.</p>
        <p className="vw-error-sub">Open it in a new tab, or try showing the site here.</p>
        <div className="vw-error-acts">
          <a className="btn" href={url} target="_blank" rel="noopener noreferrer">
            Open in a new tab <ArrowUpRight size={15} />
          </a>
          <button type="button" className="btn outline" onClick={onShowHere}>
            Show the site here
          </button>
        </div>
      </div>
    );
  if (blocked)
    return (
      <div className="vw-error" role="alert">
        <BrokenThread className="vw-error-glyph" />
        <p className="vw-error-line">This site doesn&rsquo;t let other apps show it.</p>
        <p className="vw-error-sub">It opens in a new tab in one click.</p>
        <div className="vw-error-acts">
          <a className="btn" href={url} target="_blank" rel="noopener noreferrer">
            Open in a new tab <ArrowUpRight size={15} />
          </a>
        </div>
      </div>
    );
  // no HTTP status at all means the request itself never made it
  const unreachable = errorClass(error) === "transport" || status === 502 || status === undefined;
  const busy = status === 429;
  const line = busy
    ? "The reader is catching its breath."
    : unreachable
      ? "I couldn't reach that site just now."
      : `This ${what} won't open here.`;
  const sub = busy
    ? "Try again in a minute — or open it in a new tab now."
    : unreachable
      ? "It may still open in a new tab."
      : "It can still open in a new tab.";
  return (
    <div className="vw-error" role="alert">
      <BrokenThread className="vw-error-glyph" />
      <p className="vw-error-line">{line}</p>
      <p className="vw-error-sub">{sub}</p>
      <div className="vw-error-acts">
        <a className="btn" href={url} target="_blank" rel="noopener noreferrer">
          Open in a new tab <ArrowUpRight size={15} />
        </a>
        {(busy || unreachable) && onRetry && (
          <button type="button" className="btn outline" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
