"use client";

import { useEffect, useMemo, useRef } from "react";
import { useReader } from "@/features/viewer/hooks";
import { readerDocument } from "@/features/viewer/reader-document";
import { useViewerStore } from "@/features/viewer/store";
import { OpenOriginal, PanelHead, ReaderSkeleton, ViewerError } from "@/features/viewer/components/panel-parts";
import type { ReaderArticle } from "@/lib/data/types";
import { hostOf, safeHttpUrl } from "@/lib/links";

/* A web page, inside Araknet. Reader: the page's article in our typography,
   in a sandboxed frame with an opaque origin. Live: the site itself, offered
   only when the site allows being framed. */
export function WebView({ url, live }: { url: string; live: boolean }) {
  const q = useReader(url);
  const replace = useViewerStore((s) => s.replace);
  const data = q.data;

  /* the reader looked and found a PDF: this entry becomes the PDF view */
  useEffect(() => {
    if (data?.kind === "pdf") replace({ kind: "pdf", url: data.url || url, title: data.title });
  }, [data, url, replace]);

  const article = data?.kind === "article" ? data : null;
  const finalUrl = article?.url || url;
  const showLive = live && !!article?.framable;

  const tools = (
    <>
      {article?.framable && (
        <div className="vw-seg" role="group" aria-label="View">
          <button
            type="button"
            aria-pressed={!showLive}
            onClick={() => replace({ kind: "web", url, live: false })}
          >
            Reader
          </button>
          <button type="button" aria-pressed={showLive} onClick={() => replace({ kind: "web", url, live: true })}>
            Live
          </button>
        </div>
      )}
      <OpenOriginal url={finalUrl} />
    </>
  );

  return (
    <>
      <PanelHead
        kicker={
          <>
            <span className="vw-dot" aria-hidden="true" />
            <span className="vw-host">{hostOf(finalUrl)}</span>
          </>
        }
        title={article?.title || (q.isError ? hostOf(url) : q.isPending ? "Opening…" : hostOf(finalUrl))}
        tools={tools}
      />
      <div className="vw-body">
        {q.isPending || data?.kind === "pdf" ? (
          <ReaderSkeleton />
        ) : q.isError || !article ? (
          <ViewerError error={q.error} url={url} onRetry={() => void q.refetch()} />
        ) : showLive ? (
          <iframe
            key="live"
            className="vw-frame live"
            title={`${article.title || hostOf(finalUrl)} (live site)`}
            src={finalUrl}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            referrerPolicy="no-referrer"
          />
        ) : (
          <ReaderFrame key="reader" article={article} />
        )}
      </div>
    </>
  );
}

/* The reading view. Its only line back to us is postMessage: a link click
   inside it opens in this panel (or a new tab with a modifier), and Esc
   closes the panel. Messages count only from this frame, and only for
   http(s) URLs. */
function ReaderFrame({ article }: { article: ReaderArticle }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const srcDoc = useMemo(() => readerDocument(article), [article]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const frame = ref.current?.contentWindow;
      if (!frame || ev.source !== frame) return;
      const d = ev.data as { type?: unknown; href?: unknown; newTab?: unknown } | null;
      if (!d || typeof d !== "object") return;
      if (d.type === "araknet-escape") {
        useViewerStore.getState().close();
        return;
      }
      if (d.type !== "araknet-open" || typeof d.href !== "string") return;
      const href = safeHttpUrl(d.href);
      if (!href) return;
      if (d.newTab === true) window.open(href, "_blank", "noopener,noreferrer");
      else useViewerStore.getState().openUrl(href);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return (
    <iframe
      ref={ref}
      className="vw-frame"
      title={`${article.title || "Page"} (reading view)`}
      sandbox="allow-scripts allow-popups"
      srcDoc={srcDoc}
    />
  );
}
