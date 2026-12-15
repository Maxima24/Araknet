"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Check, Link2, MessageCircleQuestion, MoreHorizontal, RotateCw } from "lucide-react";
import { useReader } from "@/features/viewer/hooks";
import { readerDocument } from "@/features/viewer/reader-document";
import { useViewerStore } from "@/features/viewer/store";
import { storeViewMode, storedViewMode, type ViewMode } from "@/features/viewer/view-mode";
import type { PageAsker } from "@/features/viewer/page-ask";
import { AskRow } from "@/features/viewer/components/ask-row";
import { OpenOriginal, PanelHead, ReaderSkeleton, ViewerError } from "@/features/viewer/components/panel-parts";
import type { ReaderArticle } from "@/lib/data/types";
import { ApiError } from "@/lib/data/araknet/client";
import { hostOf, safeHttpUrl } from "@/lib/links";
import { cn } from "@/utils/cn";

const SLOW_LIVE_MS = 8000;

/* Videos play in their own sites' embeddable players, which are made to be framed. */
export function videoEmbed(url: string): { src: string; title: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  const ok = (id: string | null | undefined) => (id && /^[\w-]{6,20}$/.test(id) ? id : null);
  let id: string | null = null;
  if (host === "youtube.com")
    id = ok(u.pathname === "/watch" ? u.searchParams.get("v") : u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/)?.[1]);
  else if (host === "youtu.be") id = ok(u.pathname.slice(1).split("/")[0]);
  if (id) return { src: `https://www.youtube-nocookie.com/embed/${id}`, title: "YouTube video" };
  const vimeo = host === "vimeo.com" ? u.pathname.match(/^\/(\d{5,12})(?:\/|$)/)?.[1] : null;
  if (vimeo) return { src: `https://player.vimeo.com/video/${vimeo}`, title: "Vimeo video" };
  return null;
}

export function WebView(props: { url: string; live?: boolean; asker?: PageAsker }) {
  const video = useMemo(() => videoEmbed(props.url), [props.url]);
  return video ? <VideoView url={props.url} video={video} /> : <PageView {...props} />;
}

function VideoView({ url, video }: { url: string; video: { src: string; title: string } }) {
  return (
    <>
      <PanelHead kicker={<Address url={url} />} title={video.title} tools={<OpenOriginal url={url} className="vw-act vw-roomy" />} />
      <div className="vw-body">
        <iframe
          className="vw-frame live"
          title={video.title}
          src={video.src}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
        />
      </div>
    </>
  );
}

/* When Araknet's reader can't read a link, the person's own browser often still can:
   an image, a video or audio file is shown as it is; a page whose site allows framing
   opens as the site itself. Only a site that refuses both gets "open in a new tab". */
function AsItIs({ error, url, onRetry }: { error: unknown; url: string; onRetry: () => void }) {
  const site = error instanceof ApiError ? error.site : undefined;
  const type = site?.contentType ?? "";
  const [showHere, setShowHere] = useState(false);
  if (type.startsWith("image/"))
    return (
      <div className="vw-media">
        {/* the person's own browser loads it, as it would from the link itself */}
        <img src={url} alt="" referrerPolicy="no-referrer" />
      </div>
    );
  if (type.startsWith("video/"))
    return (
      <div className="vw-media">
        <video src={url} controls playsInline />
      </div>
    );
  if (type.startsWith("audio/"))
    return (
      <div className="vw-media">
        <audio src={url} controls />
      </div>
    );
  // a page (or plain text) the site lets others frame; other files would only download, unseen
  if (site?.framable && (!type || /^text\/|html|xml|json/.test(type))) return <DirectFrame url={url} />;
  if (showHere) return <DirectFrame url={url} unsure />;
  return (
    <ViewerError
      error={error}
      url={url}
      onRetry={onRetry}
      blocked={site?.framable === false}
      // turned away by the site, which may still show itself to the person's own browser
      onShowHere={site?.status && site.framable !== false ? () => setShowHere(true) : undefined}
    />
  );
}

/* `unsure`: nobody could tell whether the site allows being shown here (it turned our server
   away), and a refusing site leaves only the browser's blank page — so the way out stays in view. */
function DirectFrame({ url, unsure = false }: { url: string; unsure?: boolean }) {
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), SLOW_LIVE_MS);
    return () => clearTimeout(t);
  }, [url]);
  return (
    <>
      {unsure ? (
        <div className="vw-hint" role="status">
          <p>Blank below? Then this site doesn&rsquo;t let other apps show it.</p>
          <div className="vw-hint-acts">
            <a className="vw-act" href={url} target="_blank" rel="noopener noreferrer">
              <ArrowUpRight /> Open in a new tab
            </a>
          </div>
        </div>
      ) : slow && !loaded && (
        <div className="vw-hint" role="status">
          <p>This site is slow to open here.</p>
          <div className="vw-hint-acts">
            <a className="vw-act" href={url} target="_blank" rel="noopener noreferrer">
              <ArrowUpRight /> Open in a new tab
            </a>
          </div>
        </div>
      )}
      <iframe
        className="vw-frame live"
        title={`${hostOf(url)} (live site)`}
        src={url}
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
      />
    </>
  );
}

/* A web page, inside Araknet. Live — the site itself — when the site allows
   being framed (and the user hasn't chosen Reader for it); Reader — the
   page's article in our typography, in a sandboxed frame with an opaque
   origin — otherwise, one click away either way. A live site that doesn't
   load in time is replaced by Reader by itself, and comes back if it loads. */
function PageView({ url, live, asker }: { url: string; live?: boolean; asker?: PageAsker }) {
  const q = useReader(url);
  const replace = useViewerStore((s) => s.replace);
  const data = q.data;

  /* the reader looked and found a PDF: this entry becomes the PDF view */
  useEffect(() => {
    if (data?.kind === "pdf") replace({ kind: "pdf", url: data.url || url, title: data.title });
  }, [data, url, replace]);

  const article = data?.kind === "article" ? data : null;
  const finalUrl = article?.url || url;
  const host = hostOf(finalUrl);
  const remembered = useMemo(() => storedViewMode(host), [host]);
  const mode: ViewMode = !article?.framable
    ? "reader"
    : live === true
      ? "live"
      : live === false
        ? "reader"
        : (remembered ?? "live");
  const showLive = mode === "live";

  /* an explicit pick is remembered for the whole site */
  function pick(m: ViewMode) {
    storeViewMode(host, m);
    replace({ kind: "web", url, live: m === "live" });
  }

  /* Live: loading until the frame says it loaded; a frame that stays silent
     gets a gentle way out */
  const [liveNonce, setLiveNonce] = useState(0);
  const [liveLoaded, setLiveLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!showLive) return;
    setLiveLoaded(false);
    setSlow(false);
    const t = setTimeout(() => setSlow(true), SLOW_LIVE_MS);
    return () => clearTimeout(t);
  }, [showLive, finalUrl, liveNonce]);

  function reload() {
    if (showLive) setLiveNonce((n) => n + 1);
    else void q.refetch();
  }

  /* copy link, confirmed in place */
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 1800);
    return () => clearTimeout(t);
  }, [copied]);
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(finalUrl);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  }

  const [askOpen, setAskOpen] = useState(false);
  const askBtn = useRef<HTMLButtonElement>(null);
  const canAsk = !!asker && !!article;
  const fellBack = showLive && slow && !liveLoaded; // the live site is silent: Reader stands in
  const loading = q.isFetching || (showLive && !liveLoaded && !slow);

  const tools = (
    <>
      {article?.framable && (
        <div className="vw-seg" role="group" aria-label="View">
          <button type="button" aria-pressed={!showLive} onClick={() => pick("reader")}>
            Reader
          </button>
          <button type="button" aria-pressed={showLive} onClick={() => pick("live")}>
            Live
          </button>
        </div>
      )}
      {canAsk && (
        <button
          ref={askBtn}
          type="button"
          className={cn("vw-act vw-askbtn", askOpen && "on")}
          aria-label="Ask about this page"
          aria-expanded={askOpen}
          onClick={() => setAskOpen((o) => !o)}
        >
          <MessageCircleQuestion /> Ask<span className="vw-long"> about this page</span>
        </button>
      )}
      <OpenOriginal url={finalUrl} className="vw-act vw-roomy" />
      <button type="button" className="vw-act vw-roomy" onClick={() => void copyLink()}>
        {copied === "yes" ? <Check /> : <Link2 />} Copy link
      </button>
      <MoreMenu url={finalUrl} onCopy={() => void copyLink()} />
      <span className={cn("vw-note", copied && "on")} role="status">
        {copied === "yes" ? "Link copied." : copied === "no" ? "Couldn't copy — the address is above." : ""}
      </span>
    </>
  );

  return (
    <>
      {loading && <div className="vw-loadbar" aria-hidden="true" />}
      <PanelHead
        lead={
          <button type="button" className="vw-btn" aria-label="Reload" title="Reload" disabled={!data} onClick={reload}>
            <RotateCw />
          </button>
        }
        kicker={<Address url={finalUrl} />}
        title={article?.title || (q.isError ? hostOf(url) : q.isPending ? "Opening…" : host)}
        tools={tools}
      />
      <div className="vw-body">
        {q.isPending || data?.kind === "pdf" ? (
          <ReaderSkeleton />
        ) : q.isError || !article ? (
          <AsItIs error={q.error} url={url} onRetry={() => void q.refetch()} />
        ) : showLive ? (
          <>
            {fellBack && (
              <div className="vw-hint" role="status">
                <p>The live site didn&rsquo;t load here, so this is Reader.</p>
                <div className="vw-hint-acts">
                  <button type="button" className="vw-act" onClick={() => setLiveNonce((n) => n + 1)}>
                    <RotateCw /> Try live again
                  </button>
                  <a className="vw-act" href={finalUrl} target="_blank" rel="noopener noreferrer">
                    <ArrowUpRight /> Open original
                  </a>
                </div>
              </div>
            )}
            {fellBack && <ReaderFrame key="reader-fallback" article={article} />}
            <iframe
              key={`live:${liveNonce}`}
              className="vw-frame live"
              style={fellBack ? { display: "none" } : undefined}
              title={`${article.title || host} (live site)`}
              src={finalUrl}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              referrerPolicy="no-referrer"
              onLoad={() => setLiveLoaded(true)}
            />
          </>
        ) : (
          <ReaderFrame key="reader" article={article} />
        )}
      </div>
      {canAsk && askOpen && asker && (
        <AskRow
          asker={asker}
          page={{ url: safeHttpUrl(finalUrl) ?? url, title: article.title || host, host }}
          onHide={() => {
            setAskOpen(false);
            askBtn.current?.focus(); // focus stays in the panel
          }}
        />
      )}
    </>
  );
}

/* The address, as a browser shows it: the scheme quiet, the site clear, a
   long path shortened in the middle — the whole thing on hover. */
function Address({ url }: { url: string }) {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return <span className="vw-addr">{url}</span>;
  }
  let rest = u.pathname + u.search + u.hash;
  try {
    rest = decodeURI(rest);
  } catch {
    /* shown as it is */
  }
  if (rest === "/") rest = "";
  const tail = rest.length > 24 ? rest.slice(-14) : "";
  const head = rest.slice(0, rest.length - tail.length);
  return (
    <span className="vw-addr" title={url}>
      <span className="vw-scheme">{u.protocol}//</span>
      <span className="vw-hostname">{u.host}</span>
      {head && <span className="vw-path-a">{head}</span>}
      {tail && <span className="vw-path-b">{tail}</span>}
    </span>
  );
}

/* Narrow panels fold Open original and Copy link in here. */
function MoreMenu({ url, onCopy }: { url: string; onCopy: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (ev: PointerEvent) => {
      if (!ref.current?.contains(ev.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);
  return (
    <div
      className="vw-more"
      ref={ref}
      onKeyDown={(ev) => {
        if (ev.key === "Escape" && open) {
          ev.preventDefault(); // Esc closes the menu, not the panel
          ev.stopPropagation();
          setOpen(false);
          ref.current?.querySelector<HTMLButtonElement>(".vw-more-btn")?.focus();
        }
      }}
    >
      <button
        type="button"
        className="vw-act vw-more-btn"
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreHorizontal />
      </button>
      {open && (
        <div className="vw-menu" role="menu">
          <a role="menuitem" href={url} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
            <ArrowUpRight /> Open original
          </a>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCopy();
              setOpen(false);
            }}
          >
            <Link2 /> Copy link
          </button>
        </div>
      )}
    </div>
  );
}

/* The reading view. Its only line back to us is postMessage: a link click
   inside it opens in this panel (or a new tab with a modifier), Esc and the
   expand shortcut reach the panel. Messages count only from this frame, and
   only for http(s) URLs. */
function ReaderFrame({ article }: { article: ReaderArticle }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const srcDoc = useMemo(() => readerDocument(article), [article]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const frame = ref.current?.contentWindow;
      if (!frame || ev.source !== frame) return;
      const d = ev.data as { type?: unknown; href?: unknown; newTab?: unknown } | null;
      if (!d || typeof d !== "object") return;
      const viewer = useViewerStore.getState();
      if (d.type === "araknet-escape") {
        if (!document.querySelector(".modalback")) viewer.escape();
        return;
      }
      if (d.type === "araknet-expand") {
        viewer.setExpanded(!viewer.expanded);
        return;
      }
      if (d.type !== "araknet-open" || typeof d.href !== "string") return;
      const href = safeHttpUrl(d.href);
      if (!href) return;
      if (d.newTab === true) window.open(href, "_blank", "noopener,noreferrer");
      else viewer.openUrl(href);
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
