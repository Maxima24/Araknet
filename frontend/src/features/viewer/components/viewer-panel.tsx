"use client";

import { useEffect, useRef } from "react";
import { DocumentView } from "@/features/viewer/components/document-view";
import { PdfView } from "@/features/viewer/components/pdf-view";
import { WebView } from "@/features/viewer/components/web-view";
import { currentEntry, useViewerStore } from "@/features/viewer/store";

/* The side panel where links, PDFs and written documents open — the user
   never leaves Araknet to read what an answer points at. It takes the slot
   Answer Details uses; on a phone it is a full-height sheet. Esc closes it,
   and focus returns to whatever opened it. */
export function ViewerPanel() {
  const entry = useViewerStore(currentEntry);
  const index = useViewerStore((s) => s.index);
  const close = useViewerStore((s) => s.close);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape" || ev.defaultPrevented) return;
      if (document.querySelector(".modalback")) return; // a dialog on top takes Esc first
      close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);

  if (!entry) return null;
  const label =
    entry.kind === "doc" ? `Document: ${entry.title}` : entry.kind === "pdf" ? "PDF viewer" : "Web page viewer";

  return (
    <aside className="viewer" aria-label={label} ref={ref} tabIndex={-1}>
      {entry.kind === "web" ? (
        <WebView key={`${index}:${entry.url}`} url={entry.url} live={!!entry.live} />
      ) : entry.kind === "pdf" ? (
        <PdfView key={`${index}:${entry.url}`} url={entry.url} title={entry.title} />
      ) : (
        <DocumentView key={`${index}:${entry.title}`} title={entry.title} body={entry.body} />
      )}
    </aside>
  );
}
