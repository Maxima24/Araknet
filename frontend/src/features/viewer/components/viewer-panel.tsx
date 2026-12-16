"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DocumentView } from "@/features/viewer/components/document-view";
import { PanelSizer } from "@/features/viewer/components/panel-sizer";
import { PdfView } from "@/features/viewer/components/pdf-view";
import { WebView } from "@/features/viewer/components/web-view";
import type { PageAsker } from "@/features/viewer/page-ask";
import { currentEntry, useViewerStore } from "@/features/viewer/store";
import { cn } from "@/utils/cn";

/* The side panel where links, PDFs and written documents open — the user
   never leaves Araknet to read what an answer points at. It takes the slot
   Answer Details uses, can be widened by its inner edge or expanded over the
   whole chat, and on a phone it is a full-height sheet. Esc shrinks an
   expanded panel, then closes it; focus returns to whatever opened it. */
export function ViewerPanel({ asker }: { asker?: PageAsker }) {
  const entry = useViewerStore(currentEntry);
  const index = useViewerStore((s) => s.index);
  const expanded = useViewerStore((s) => s.expanded);
  const ref = useRef<HTMLElement | null>(null);
  /* the sizer needs the panel element itself; a child's effects run before
     its parent's ref is set, so it is handed down once it exists */
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  const attach = useCallback((el: HTMLElement | null) => {
    ref.current = el;
    setPanel(el);
  }, []);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.defaultPrevented) return;
      const viewer = useViewerStore.getState();
      if ((ev.metaKey || ev.ctrlKey) && ev.shiftKey && !ev.altKey && ev.code === "KeyE") {
        ev.preventDefault();
        viewer.setExpanded(!viewer.expanded);
        return;
      }
      if (ev.key !== "Escape") return;
      if (document.querySelector(".modalback")) return; // a dialog on top takes Esc first
      viewer.escape();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  if (!entry) return null;
  const label =
    entry.kind === "doc" ? `Document: ${entry.title}` : entry.kind === "pdf" ? "PDF viewer" : "Web page viewer";

  return (
    <aside className={cn("viewer", expanded && "expanded")} aria-label={label} ref={attach} tabIndex={-1}>
      <PanelSizer panel={panel} expanded={expanded} />
      {entry.kind === "web" ? (
        <WebView
          key={`${index}:${entry.url}`}
          url={entry.url}
          live={entry.live}
          hint={entry.hint}
          autoplay={entry.autoplay}
          asker={asker}
        />
      ) : entry.kind === "pdf" ? (
        <PdfView key={`${index}:${entry.url}`} url={entry.url} title={entry.title} />
      ) : (
        <DocumentView key={`${index}:${entry.title}`} title={entry.title} body={entry.body} />
      )}
    </aside>
  );
}
