"use client";

import { ArrowUpRight, ChevronLeft, ChevronRight, X } from "lucide-react";
import { BrokenThread } from "@/components/ui/broken-thread";
import { useViewerStore } from "@/features/viewer/store";
import { errorClass, errorStatus } from "@/lib/data/araknet/client";

/* The panel's header: its own back/forward, where this came from, close —
   then the title, then the tools for this kind of thing. */
export function PanelHead({
  kicker,
  title,
  tools,
}: {
  kicker: React.ReactNode;
  title: React.ReactNode;
  tools?: React.ReactNode;
}) {
  const canBack = useViewerStore((s) => s.index > 0);
  const canForward = useViewerStore((s) => s.index < s.stack.length - 1);
  const back = useViewerStore((s) => s.back);
  const forward = useViewerStore((s) => s.forward);
  const close = useViewerStore((s) => s.close);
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
        </div>
        <div className="vw-source">{kicker}</div>
        <button type="button" className="vw-btn vw-close" aria-label="Close panel" title="Close (Esc)" onClick={close}>
          <X />
        </button>
      </div>
      <h2 className="vw-title">{title}</h2>
      {tools && <div className="vw-tools">{tools}</div>}
    </header>
  );
}

/* "Open original" — always a real new tab, never a navigation away. */
export function OpenOriginal({ url }: { url: string }) {
  return (
    <a className="vw-act" href={url} target="_blank" rel="noopener noreferrer">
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
}: {
  error: unknown;
  url: string;
  what?: "page" | "document";
  onRetry?: () => void;
}) {
  const status = errorStatus(error);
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
