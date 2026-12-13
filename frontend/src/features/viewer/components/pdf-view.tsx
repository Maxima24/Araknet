"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Download } from "lucide-react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import { BrokenThread } from "@/components/ui/broken-thread";
import { usePdfBytes } from "@/features/viewer/hooks";
import { OpenOriginal, PanelHead, ViewerError } from "@/features/viewer/components/panel-parts";
import { CSS_UNITS, PdfAssets, loadPdfjs, type PdfJs } from "@/features/viewer/pdf/pdfjs";
import { PdfViewer, type PageSize } from "@/features/viewer/pdf/pdf-viewer";
import { fileNameOf, hostOf } from "@/lib/links";

/* A PDF, inside Araknet and drawn by us: the bytes come through our own
   origin (checked, with our error screens), then pdf.js — loaded only now —
   lays the pages out on the web. Same on a phone as on a desktop. */
export function PdfView({ url, title }: { url: string; title?: string }) {
  const bytes = usePdfBytes(url);
  const file = bytes.status === "ready" ? bytes.file : null;
  const name = file?.name || fileNameOf(url);
  const [docTitle, setDocTitle] = useState<string | null>(null);
  const shown = (title && !isFileName(title) ? title : docTitle) || name;

  /* the download is the exact bytes shown, under the server's filename */
  const [saveUrl, setSaveUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return;
    const u = URL.createObjectURL(new Blob([file.bytes], { type: "application/pdf" }));
    setSaveUrl(u);
    return () => {
      URL.revokeObjectURL(u);
      setSaveUrl(null);
    };
  }, [file]);

  return (
    <>
      <PanelHead
        kicker={
          <>
            <span className="vw-tag">PDF</span>
            <span className="vw-host">{hostOf(url)}</span>
          </>
        }
        title={shown}
        tools={
          <>
            <OpenOriginal url={url} />
            <DownloadLink href={saveUrl} name={name} />
          </>
        }
      />
      <div className="vw-body">
        {bytes.status === "loading" ? (
          <PdfLoading loaded={bytes.loaded} total={bytes.total} />
        ) : bytes.status === "error" ? (
          <ViewerError error={bytes.error} url={url} what="document" onRetry={bytes.retry} />
        ) : (
          <PdfDocument
            key={url}
            bytes={bytes.file.bytes}
            url={url}
            name={name}
            saveUrl={saveUrl}
            onTitle={setDocTitle}
          />
        )}
      </div>
    </>
  );
}

const isFileName = (s: string) => /^[^\s]+\.[a-z0-9]{2,4}$/i.test(s.trim());

/* the document's own title, when it has a real one (not "Untitled", not a
   word processor's "Microsoft Word - draft.docx") */
function cleanTitle(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.replace(/\s+/g, " ").trim().slice(0, 200);
  if (t.length < 3 || isFileName(t) || /^(untitled|microsoft (word|powerpoint|excel)\b)/i.test(t) || /\.(docx?|pptx?|xlsx?|odt|tex|indd)$/i.test(t))
    return null;
  return t;
}

function DownloadLink({ href, name, className = "vw-act" }: { href: string | null; name: string; className?: string }) {
  return href ? (
    <a className={className} href={href} download={name}>
      <Download /> Download
    </a>
  ) : (
    <span className={className} aria-disabled="true">
      <Download /> Download
    </span>
  );
}

type DocState =
  | { status: "opening" }
  | { status: "ready"; pdfjs: PdfJs; doc: PDFDocumentProxy; first: PageSize }
  | { status: "error"; error: unknown };

function PdfDocument({
  bytes,
  url,
  name,
  saveUrl,
  onTitle,
}: {
  bytes: ArrayBuffer;
  url: string;
  name: string;
  saveUrl: string | null;
  onTitle: (title: string | null) => void;
}) {
  const [state, setState] = useState<DocState>({ status: "opening" });

  useEffect(() => {
    let task: PDFDocumentLoadingTask | null = null;
    let dead = false;
    void (async () => {
      try {
        const pdfjs = await loadPdfjs();
        if (dead) return;
        task = pdfjs.getDocument({
          // pdf.js takes ownership of what it is given: it gets a copy, so the
          // download and back/forward keep the original
          data: new Uint8Array(bytes.slice(0)),
          docBaseUrl: url, // relative links inside the PDF resolve against where it lives
          enableXfa: false,
          BinaryDataFactory: PdfAssets,
          stopAtErrors: false,
          verbosity: 0,
        });
        const doc = await task.promise;
        const p1 = await doc.getPage(1);
        const v = p1.getViewport({ scale: CSS_UNITS });
        if (dead) return;
        setState({ status: "ready", pdfjs, doc, first: { w: v.width, h: v.height } });
        const meta = await doc.getMetadata().catch(() => null);
        if (!dead) onTitle(cleanTitle((meta?.info as { Title?: unknown } | undefined)?.Title));
      } catch (error) {
        if (!dead) setState({ status: "error", error });
      }
    })();
    return () => {
      dead = true;
      void task?.destroy(); // ends the document and its worker
    };
  }, [bytes, url, onTitle]);

  if (state.status === "opening") return <PdfLoading loaded={1} total={1} laying />;
  if (state.status === "error") return <PdfOpenError error={state.error} url={url} name={name} saveUrl={saveUrl} />;
  return <PdfViewer pdfjs={state.pdfjs} doc={state.doc} first={state.first} />;
}

/* Loading: sheets waiting on the web, and a silk thread that fills with the
   real download progress. */
function PdfLoading({ loaded, total, laying = false }: { loaded: number; total: number | null; laying?: boolean }) {
  const pct = total ? Math.min(100, Math.round((loaded / total) * 100)) : null;
  const mb = (n: number) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0);
  const line = laying
    ? "Laying out the pages…"
    : pct !== null
      ? `Fetching the document · ${mb(loaded)} of ${mb(total as number)} MB`
      : loaded
        ? `Fetching the document · ${mb(loaded)} MB`
        : "Fetching the document…";
  return (
    <div
      className="pdf-loading"
      role="progressbar"
      aria-label="Opening the PDF"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={laying ? 100 : (pct ?? undefined)}
      aria-valuetext={line}
    >
      <div className="pdf-ghosts" aria-hidden="true">
        <div className="pdf-ghost skel" />
        <div className="pdf-ghost skel" />
      </div>
      <svg className={pct === null && !laying ? "pdf-silk wait" : "pdf-silk"} viewBox="0 0 240 14" aria-hidden="true">
        <path className="track" d="M2 7 Q 60 1, 120 7 T 238 7" pathLength={100} />
        <path
          className="fill"
          d="M2 7 Q 60 1, 120 7 T 238 7"
          pathLength={100}
          style={{ strokeDashoffset: 100 - (laying ? 100 : (pct ?? 30)) }}
        />
      </svg>
      <p className="pdf-loadline">{line}</p>
    </div>
  );
}

/* A PDF that arrived but can't be opened here, in our voice — the original
   and the download are always right there. */
function PdfOpenError({
  error,
  url,
  name,
  saveUrl,
}: {
  error: unknown;
  url: string;
  name: string;
  saveUrl: string | null;
}) {
  const kind = (error as { name?: string } | null)?.name;
  const locked = kind === "PasswordException";
  const damaged = kind === "InvalidPDFException";
  const line = locked ? "This PDF is locked with a password." : damaged ? "This PDF looks damaged." : "This PDF won't open here.";
  const sub = locked
    ? "Araknet doesn't ask for document passwords — open the original, or download it and unlock it on your device."
    : damaged
      ? "Its pages couldn't be read. The original or a download may still open elsewhere."
      : "The original or a download may still open elsewhere.";
  return (
    <div className="vw-error" role="alert">
      <BrokenThread className="vw-error-glyph" />
      <p className="vw-error-line">{line}</p>
      <p className="vw-error-sub">{sub}</p>
      <div className="vw-error-acts">
        <a className="btn" href={url} target="_blank" rel="noopener noreferrer">
          Open original <ArrowUpRight size={15} />
        </a>
        <DownloadLink href={saveUrl} name={name} className="btn outline" />
      </div>
    </div>
  );
}
