"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { AnswerMarkdown } from "@/features/chat/components/answer-markdown";
import { officeViewer, type Embed } from "@/features/viewer/embeds";
import { useViewerStore } from "@/features/viewer/store";
import type { ListingItem, ReaderListing, ReaderText, ReaderVideo, SitePreview } from "@/lib/data/types";

/* A site's own embeddable player (a video, a post, a track, a map, a shared doc). */
export function EmbedFrame({ embed }: { embed: Embed }) {
  return (
    <iframe
      className="vw-frame live"
      title={embed.title}
      src={embed.src}
      allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
      sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox allow-forms"
    />
  );
}

/* Videos from a YouTube search or channel. Picking one plays it here, in the panel's player;
   the panel's back button returns to the list. */
export function VideoList({ videos }: { videos: ReaderVideo[] }) {
  const open = useViewerStore((s) => s.open);
  if (!videos.length) return <p className="vw-cut">YouTube found no videos for this.</p>;
  return (
    <ul className="vw-videos">
      {videos.map((v) => (
        <li key={v.id}>
          <button
            type="button"
            className="vw-video"
            onClick={() => open({ kind: "web", url: `https://www.youtube.com/watch?v=${v.id}`, autoplay: true })}
          >
            <span className="vw-video-thumb">
              <img src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`} alt="" loading="lazy" referrerPolicy="no-referrer" />
              {v.length && <span className="vw-video-len">{v.length}</span>}
            </span>
            <span className="vw-video-title">{v.title}</span>
            {(v.channel || v.meta) && (
              <span className="vw-video-meta">{[v.channel, v.meta].filter(Boolean).join(" · ")}</span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

const STATE_LABEL = { open: "Open", upcoming: "Upcoming", ended: "Ended" } as const;

function ItemCard({ item }: { item: ListingItem }) {
  return (
    <>
      {item.image && <img className="vw-item-img" src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" />}
      <span className="vw-item-body">
        {(item.state || item.by) && (
          <span className="vw-item-top">
            {item.state && <span className={`vw-item-state ${item.state}`}>{STATE_LABEL[item.state]}</span>}
            {item.by && <span className="vw-item-by">{item.by}</span>}
          </span>
        )}
        <span className="vw-item-title">{item.title}</span>
        {item.facts.length > 0 && <span className="vw-item-facts">{item.facts.join(" · ")}</span>}
        {item.tags.length > 0 && (
          <span className="vw-item-tags">
            {item.tags.map((t) => (
              <span key={t}>{t}</span>
            ))}
          </span>
        )}
      </span>
    </>
  );
}

/* A list from a site's public feed (Devpost's hackathons). Picking one opens its page here;
   "Show more" opens the next page of the list, and Back returns. */
export function CardList({ listing }: { listing: ReaderListing }) {
  const open = useViewerStore((s) => s.open);
  const go = (url: string, hint?: string) => open({ kind: "web", url, ...(hint ? { hint } : {}) });
  const single = listing.items.length === 1 && !!listing.note;
  return (
    <>
      {listing.note && (
        <div className="vw-hint" role="status">
          <p>{listing.note}</p>
        </div>
      )}
      {!single && listing.total !== null && (
        <p className="vw-list-count">
          {listing.total.toLocaleString()} found on {listing.source}
          {listing.total > listing.items.length ? `, ${listing.items.length} shown` : ""}
        </p>
      )}
      {listing.total === null && !listing.archived && (
        <p className="vw-list-count">This page is a list rather than an article. Its headlines, each opening here:</p>
      )}
      {listing.items.length === 0 && <p className="vw-cut">{listing.source} found nothing for this.</p>}
      <ul className="vw-items">
        {listing.items.map((item) => (
          <li key={item.url}>
            {single ? (
              <div className="vw-item">
                <ItemCard item={item} />
              </div>
            ) : (
              <button type="button" className="vw-item" onClick={() => go(item.url, item.title)}>
                <ItemCard item={item} />
              </button>
            )}
          </li>
        ))}
      </ul>
      <div className="vw-list-more">
        {listing.next && (
          <button type="button" className="btn outline" onClick={() => go(listing.next!)}>
            Show more
          </button>
        )}
        {single && listing.source === "Devpost" && (
          <button type="button" className="btn outline" onClick={() => go("https://devpost.com/hackathons")}>
            All hackathons on Devpost
          </button>
        )}
      </div>
    </>
  );
}

/* Word, Excel and PowerPoint, in Microsoft's free web viewer, which fetches the file from its
   public link. Its limits: 10 MB for Word and PowerPoint, 5 MB for Excel. */
export function OfficeFrame({ url, size }: { url: string; size?: number | null }) {
  const excel = /\.xlsx?$/i.test(new URL(url).pathname);
  const tooBig = !!size && size > (excel ? 5 : 10) * 1024 * 1024;
  // Microsoft's viewer stays a blank white page for 8-20 s while it converts the file, and what
  // happens inside it can't be seen from here: so for the first 20 s the panel says it is working
  const [waited, setWaited] = useState(0);
  useEffect(() => {
    setWaited(0);
    const t = setInterval(() => setWaited((s) => Math.min(s + 1, 20)), 1000);
    return () => clearInterval(t);
  }, [url]);
  const opening = waited < 20;
  return (
    <>
      {opening && <div className="vw-loadbar" aria-hidden="true" />}
      {tooBig && (
        <div className="vw-hint" role="status">
          <p>This file may be too large for the viewer ({excel ? "5" : "10"} MB at most).</p>
          <div className="vw-hint-acts">
            <a className="vw-act" href={url} target="_blank" rel="noopener noreferrer">
              <ArrowUpRight /> Open in a new tab
            </a>
          </div>
        </div>
      )}
      <iframe
        className="vw-frame live"
        title="Office document"
        src={officeViewer(url)}
        referrerPolicy="no-referrer"
        // allow-forms: the viewer loads the document by posting a form inside itself; without it
        // the frame stays blank (checked in Chrome on Dec 16)
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"
      />
      <p className="vw-credit" role="status">
        {opening
          ? `Microsoft\u2019s free Office viewer is opening the file. It can take 10\u201320 seconds${waited >= 3 ? ` (${waited} s)` : ""}.`
          : "Shown with Microsoft\u2019s free Office viewer."}
      </p>
    </>
  );
}

/* CSV and TSV rows: quoted fields, doubled quotes and line breaks inside quotes. */
export function parseDelimited(text: string, sep: string, maxRows = 1000): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length && rows.length < maxRows; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') (field += '"'), i++;
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === sep) row.push(field), (field = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if ((field || row.length) && rows.length < maxRows) row.push(field), rows.push(row);
  return rows;
}

const MAX_COLS = 60;

/* Whether a table's first row names its columns. Many files start straight with data, so a row
   with an empty cell, a repeated cell, or a number in it is taken as data. */
export function hasHeader(rows: string[][]): boolean {
  const first = rows[0].map((c) => c.trim());
  return (
    first.every((c) => c !== "" && !/^[-+$€£¥₹]?\s*[\d.,]+%?$/.test(c)) &&
    new Set(first.map((c) => c.toLowerCase())).size === first.length
  );
}

/* A text file laid out by kind: a table, tidied JSON, formatted Markdown, or the text as it is.
   Everything is rendered as text by React: nothing in the file can run. */
export function TextFile({ file }: { file: ReaderText }) {
  const view = useMemo(() => {
    if (file.format === "csv" || file.format === "tsv") {
      const rows = parseDelimited(file.body, file.format === "csv" ? "," : "\t");
      if (rows.length > 1 && rows[0].length > 1)
        return { kind: "table" as const, rows, header: hasHeader(rows) ? rows[0] : null };
    }
    if (file.format === "json") {
      try {
        return { kind: "pre" as const, text: JSON.stringify(JSON.parse(file.body), null, 2) };
      } catch {
        /* not whole JSON (cut off, or JSON lines): shown as it is */
      }
    }
    if (file.format === "markdown") return { kind: "markdown" as const };
    return { kind: "pre" as const, text: file.body };
  }, [file]);
  return (
    <div className="vw-scroll">
      {file.truncated && <p className="vw-cut">The start of a long file is shown here. The whole file opens in a new tab.</p>}
      {view.kind === "markdown" ? (
        <article className="vw-doc">
          <AnswerMarkdown text={file.body} />
        </article>
      ) : view.kind === "table" ? (
        <div className="vw-tablewrap">
          <table className="vw-table">
            {view.header && (
              <thead>
                <tr>
                  {view.header.slice(0, MAX_COLS).map((c, i) => (
                    <th key={i}>{c}</th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {(view.header ? view.rows.slice(1) : view.rows).map((r, i) => (
                <tr key={i}>
                  {r.slice(0, MAX_COLS).map((c, j) => (
                    <td key={j}>{c}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <pre className="vw-pre">{view.text}</pre>
      )}
    </div>
  );
}

/* A site that works only in its own tab (an app, or a site that refuses both our reader and
   framing): what it says about itself, and one click to open it. */
export function PreviewCard({ url, preview, onShowHere }: { url: string; preview: SitePreview; onShowHere?: () => void }) {
  return (
    <div className="vw-card" role="status">
      {preview.image && <img className="vw-card-img" src={preview.image} alt="" referrerPolicy="no-referrer" loading="lazy" />}
      <p className="vw-card-site">{preview.siteName}</p>
      <p className="vw-card-title">{preview.title || preview.siteName}</p>
      {preview.description && <p className="vw-card-desc">{preview.description}</p>}
      <p className="vw-card-why">This site only works in its own tab.</p>
      <div className="vw-error-acts">
        <a className="btn" href={url} target="_blank" rel="noopener noreferrer">
          Open in a new tab <ArrowUpRight size={15} />
        </a>
        {onShowHere && (
          <button type="button" className="btn outline" onClick={onShowHere}>
            Show the site here
          </button>
        )}
      </div>
    </div>
  );
}
