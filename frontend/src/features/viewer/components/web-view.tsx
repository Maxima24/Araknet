"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Check, Link2, MessageCircleQuestion, MoreHorizontal, RotateCw } from "lucide-react";
import { useArchive, useReader, useVideoCheck } from "@/features/viewer/hooks";
import { readerDocument } from "@/features/viewer/reader-document";
import { useViewerStore } from "@/features/viewer/store";
import { storeViewMode, storedViewMode, type ViewMode } from "@/features/viewer/view-mode";
import type { PageAsker } from "@/features/viewer/page-ask";
import { AskRow } from "@/features/viewer/components/ask-row";
import { CardList, EmbedFrame, OfficeFrame, PreviewCard, TextFile, VideoList } from "@/features/viewer/components/file-views";
import { OpenOriginal, PanelHead, ReaderSkeleton, ViewerError } from "@/features/viewer/components/panel-parts";
import { OFFICE_FILE, embedFor, type Embed } from "@/features/viewer/embeds";
import type { ReaderArticle, ReaderListing } from "@/lib/data/types";
import { ApiError } from "@/lib/data/araknet/client";
import { hostOf, safeHttpUrl } from "@/lib/links";
import { cn } from "@/utils/cn";

const SLOW_LIVE_MS = 8000;

/* Videos, posts, tracks, maps and shared docs open in their sites' own embeddable players;
   Word, Excel and PowerPoint files in Microsoft's viewer. Both are decided from the address
   alone, so they open at once. Everything else goes through Araknet's reader. */
export function WebView(props: { url: string; live?: boolean; hint?: string; autoplay?: boolean; asker?: PageAsker }) {
  const embed = useMemo(() => embedFor(props.url), [props.url]);
  const office = useMemo(() => {
    try {
      return OFFICE_FILE.test(new URL(props.url).pathname);
    } catch {
      return false;
    }
  }, [props.url]);
  if (embed) return <EmbedView url={props.url} embed={embed} hint={props.hint} autoplay={props.autoplay} />;
  if (office) return <OfficeView url={props.url} />;
  return <PageView {...props} />;
}

function EmbedView({ url, embed, hint, autoplay }: { url: string; embed: Embed; hint?: string; autoplay?: boolean }) {
  // a YouTube link is checked while its player loads: models sometimes write links to videos
  // that don't exist, and the player then only offers "Watch on YouTube", which leaves Araknet
  const check = useVideoCheck(embed.youtubeId ?? null);
  const gone = check.data?.playable === false ? check.data : null;
  const src = autoplay ? `${embed.src}${embed.src.includes("?") ? "&" : "?"}autoplay=1` : embed.src;
  return (
    <>
      <PanelHead
        kicker={<Address url={url} />}
        title={gone ? "Video not available" : check.data?.title || embed.title}
        tools={<OpenOriginal url={url} className="vw-act vw-roomy" />}
      />
      <div className="vw-body">
        {gone ? <MissingVideo reason={gone.reason} hint={hint} /> : <EmbedFrame embed={{ ...embed, src }} />}
      </div>
    </>
  );
}

/* Words a link might be on that say nothing about the video */
const VAGUE = /^(here|this|link|video|this video|the video|watch|watch here|watch it|click here|youtube|on youtube)$/i;

/* A YouTube link to a video that doesn't exist, or that its owner keeps from playing in other
   apps. Instead of a dead player: say so, and show the YouTube videos that match the link's own
   words, each playing here. */
function MissingVideo({ reason, hint }: { reason?: string; hint?: string }) {
  const words = hint && hint.length >= 3 && !VAGUE.test(hint) && !/^https?:\/\//i.test(hint) ? hint : null;
  return (
    <div className="vw-scroll">
      <div className="vw-hint" role="status">
        <p>
          {reason === "not-allowed"
            ? "This video\u2019s owner doesn\u2019t let it play inside other apps."
            : "This video isn\u2019t on YouTube: the link may be mistyped, or the video was removed."}
          {words ? ` Videos on YouTube that match \u201c${words}\u201d:` : ""}
        </p>
      </div>
      {words && <MatchingVideos words={words} />}
    </div>
  );
}

function MatchingVideos({ words }: { words: string }) {
  const q = useReader(`https://www.youtube.com/results?search_query=${encodeURIComponent(words)}`);
  if (q.isPending) return <ReaderSkeleton />;
  return q.data?.kind === "videos" ? (
    <VideoList videos={q.data.videos} />
  ) : (
    <p className="vw-cut">YouTube&rsquo;s search couldn&rsquo;t be reached just now.</p>
  );
}

function fileName(url: string) {
  try {
    const last = new URL(url).pathname.split("/").filter(Boolean).pop() ?? "";
    return decodeURIComponent(last) || hostOf(url);
  } catch {
    return url;
  }
}

function OfficeView({ url }: { url: string }) {
  return (
    <>
      <PanelHead kicker={<Address url={url} />} title={fileName(url)} tools={<OpenOriginal url={url} className="vw-act vw-roomy" />} />
      <div className="vw-body">
        <OfficeFrame url={url} />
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
  // a page (or plain text) the site lets others frame; other files (a zip, an Office file whose
  // type merely contains "xml") would only download, unseen
  if (site?.framable && (!type || /^text\/|^application\/(xhtml\+xml|xml|json)$|\+(xml|json)$/.test(type)))
    return <DirectFrame url={url} />;
  if (showHere) return <DirectFrame url={url} unsure />;
  // an app, or a site that refuses both: its own card, and one click to its tab
  if (site?.preview)
    return (
      <PreviewCard
        url={url}
        preview={site.preview}
        onShowHere={site.framable === undefined && site.status ? () => setShowHere(true) : undefined}
      />
    );
  // turned away by the site, which doesn't forbid being shown in other apps: the person's own
  // browser usually gets through (a bot check lets people by), so the site is shown live here
  const refused =
    site?.status && site.framable !== false ? (
      <DirectFrame url={url} unsure />
    ) : (
      <ViewerError error={error} url={url} onRetry={onRetry} blocked={site?.framable === false} />
    );
  const gone = site?.status === 404 || site?.status === 410;
  // turned away, but the Internet Archive holds a copy: fetch it, and say so while waiting
  return site?.archived ? <ArchiveView url={url} at={site.archived} gone={gone} otherwise={refused} /> : refused;
}

function savedOn(at: string) {
  const when = new Date(at);
  return Number.isNaN(when.getTime())
    ? "an earlier date"
    : when.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function ArchiveView({ url, at, gone, otherwise }: { url: string; at: string; gone: boolean; otherwise: ReactNode }) {
  const q = useArchive(url);
  const [waited, setWaited] = useState(0);
  useEffect(() => {
    if (!q.isPending) return;
    const t = setInterval(() => setWaited((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [q.isPending]);
  if (q.isPending)
    return (
      <>
        <div className="vw-loadbar" aria-hidden="true" />
        <div className="vw-hint" role="status">
          <p>
            {gone ? "The site says this page isn\u2019t there." : "This site turned Araknet\u2019s reader away."} Getting
            the Internet Archive&rsquo;s copy from {savedOn(at)}&hellip; it usually takes 5&ndash;20 seconds
            {waited >= 3 ? ` (${waited} s)` : ""}.
          </p>
          <div className="vw-hint-acts">
            <a className="vw-act" href={url} target="_blank" rel="noopener noreferrer">
              <ArrowUpRight /> Open the live site instead
            </a>
          </div>
        </div>
        <ReaderSkeleton />
      </>
    );
  if (q.isError || !q.data) return <>{otherwise}</>;
  if (q.data.kind === "listing")
    return (
      <div className="vw-scroll">
        <ArchivedNote page={q.data} gone={gone} list />
        <CardList listing={q.data} />
      </div>
    );
  return (
    <>
      <ArchivedNote page={q.data} gone={gone} />
      <ReaderFrame article={q.data} />
    </>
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
function PageView({ url, live, hint, asker }: { url: string; live?: boolean; hint?: string; asker?: PageAsker }) {
  const q = useReader(url, hint);
  const replace = useViewerStore((s) => s.replace);
  const data = q.data;

  /* the reader looked and found a PDF: this entry becomes the PDF view */
  useEffect(() => {
    if (data?.kind === "pdf") replace({ kind: "pdf", url: data.url || url, title: data.title });
  }, [data, url, replace]);

  const article = data?.kind === "article" ? data : null;
  const textFile = data?.kind === "text" ? data : null;
  const office = data?.kind === "office" ? data : null;
  const videos = data?.kind === "videos" ? data : null;
  const listing = data?.kind === "listing" ? data : null;
  // turned away, with an Archive copy: the panel's title is the copy's (the same query the view uses)
  const site = q.error instanceof ApiError ? q.error.site : undefined;
  const archive = useArchive(url, !!site?.archived);
  const finalUrl = (article ?? textFile ?? office ?? videos ?? listing)?.url || url;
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
  const canAsk = !!asker && (!!article || !!textFile);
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
        title={
          (article ?? textFile ?? office ?? videos ?? listing)?.title ||
          (q.isError ? archive.data?.title || hostOf(url) : q.isPending ? "Opening…" : host)
        }
        tools={tools}
      />
      <div className="vw-body">
        {q.isPending || data?.kind === "pdf" ? (
          <ReaderSkeleton />
        ) : office ? (
          <OfficeFrame url={office.url} size={office.size} />
        ) : videos ? (
          <div className="vw-scroll">
            <VideoList videos={videos.videos} />
          </div>
        ) : listing ? (
          <div className="vw-scroll">
            <CardList listing={listing} />
          </div>
        ) : textFile ? (
          <TextFile file={textFile} />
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
          <>
            {article.archived && <ArchivedNote page={article} />}
            <ReaderFrame key="reader" article={article} />
          </>
        )}
      </div>
      {canAsk && askOpen && asker && (
        <AskRow
          asker={asker}
          page={{ url: safeHttpUrl(finalUrl) ?? url, title: (article ?? textFile)?.title || host, host }}
          onHide={() => {
            setAskOpen(false);
            askBtn.current?.focus(); // focus stays in the panel
          }}
        />
      )}
    </>
  );
}

/* The site turned Araknet's reader away; this is the Internet Archive's saved copy, and says so. */
function ArchivedNote({ page, gone = false, list = false }: { page: ReaderArticle | ReaderListing; gone?: boolean; list?: boolean }) {
  const date = savedOn(page.archived?.at ?? "");
  const why = gone ? "The site says this page isn\u2019t there" : "This site turned Araknet\u2019s reader away";
  return (
    <div className="vw-hint" role="status">
      <p>
        {list
          ? `${why}, so these are the headlines on the Internet Archive\u2019s copy from ${date}.`
          : `${why}, so this is the Internet Archive\u2019s copy from ${date}.`}
      </p>
      <div className="vw-hint-acts">
        <a className="vw-act" href={page.url} target="_blank" rel="noopener noreferrer">
          <ArrowUpRight /> Open the live site
        </a>
      </div>
    </div>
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
