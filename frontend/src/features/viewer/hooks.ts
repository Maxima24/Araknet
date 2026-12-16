import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiErrorFrom, araknet, ApiError, type ErrorBody } from "@/lib/data/araknet/client";
import type { ReaderArticle, ReaderListing, ReaderResponse, VideoCheck } from "@/lib/data/types";

/* The reader: GET /api/reader turns a page into a clean article (or says it
   is a PDF). Cached per URL so back/forward in the panel is instant. */
// hint: the words the link was on; they help find a page some sites won't give (Devpost)
export function useReader(url: string, hint?: string) {
  return useQuery({
    queryKey: ["reader", url],
    queryFn: () =>
      araknet<ReaderResponse>(
        "/api/reader?url=" + encodeURIComponent(url) + (hint ? "&hint=" + encodeURIComponent(hint) : ""),
      ),
    // a site that answered (refused, no article, another kind of file) won't change its mind on
    // a retry; only a failed connection is worth one more try
    retry: (n, e) => n < 1 && !(e instanceof ApiError && (e.site || (e.status ?? 0) < 500)),
    staleTime: 10 * 60_000,
    gcTime: 15 * 60_000,
  });
}

/* The Internet Archive's copy of a page whose site turned our reader away. It often takes
   7-15 s to come from the Archive, so it is asked for only once the panel says so. */
export function useArchive(url: string, enabled = true) {
  return useQuery({
    queryKey: ["reader-archive", url],
    queryFn: () => araknet<ReaderArticle | ReaderListing>("/api/reader/archive?url=" + encodeURIComponent(url)),
    enabled,
    retry: false,
    staleTime: 10 * 60_000,
    gcTime: 15 * 60_000,
  });
}

/* Whether a YouTube video exists and may play here. Asked alongside showing the player, so a
   good video never waits for it; a missing one is replaced by videos matching the link. */
export function useVideoCheck(id: string | null) {
  return useQuery({
    queryKey: ["video-check", id],
    queryFn: () => araknet<VideoCheck>("/api/reader/video?id=" + encodeURIComponent(id ?? "")),
    enabled: !!id,
    retry: false,
    staleTime: 30 * 60_000,
    gcTime: 30 * 60_000,
  });
}

/* ---------- PDF bytes ---------- */

export interface PdfFile {
  bytes: ArrayBuffer;
  name: string | null; // from content-disposition, when the server names it
}

export type PdfBytesState =
  | { status: "loading"; loaded: number; total: number | null }
  | { status: "error"; error: unknown }
  | { status: "ready"; file: PdfFile };

/* The last few PDFs stay in memory so back/forward in the panel doesn't
   download them again; older ones are let go. */
const recent = new Map<string, PdfFile>();
const KEEP = 3;
function remember(url: string, file: PdfFile) {
  recent.delete(url);
  recent.set(url, file);
  while (recent.size > KEEP) recent.delete(recent.keys().next().value as string);
}

function filenameFrom(disposition: string | null): string | null {
  const raw = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition ?? "")?.[1];
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/* PDF bytes through our own origin, read as a stream so the panel can show
   real progress. A refusal shows our error state, and anything that isn't a
   PDF is turned away before pdf.js ever sees it. */
async function fetchPdf(
  url: string,
  signal: AbortSignal,
  onProgress: (loaded: number, total: number | null) => void,
): Promise<PdfFile> {
  const res = await fetch("/api/reader/file?url=" + encodeURIComponent(url), { signal });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as ErrorBody;
    console.debug("api", "/api/reader/file", res.status, data.error);
    throw apiErrorFrom(res.status, data);
  }
  if (!/application\/pdf/i.test(res.headers.get("content-type") ?? "")) {
    throw new ApiError("not a pdf", "refusal", 415);
  }
  const total = Number(res.headers.get("content-length")) || null;
  const name = filenameFrom(res.headers.get("content-disposition"));
  if (!res.body) return { bytes: await res.arrayBuffer(), name };

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  let last = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    const now = performance.now();
    if (now - last > 80) {
      last = now;
      onProgress(loaded, total);
    }
  }
  const bytes = new Uint8Array(loaded);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.byteLength;
  }
  return { bytes: bytes.buffer, name };
}

export function usePdfBytes(url: string): PdfBytesState & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<PdfBytesState>(() => {
    const hit = recent.get(url);
    return hit ? { status: "ready", file: hit } : { status: "loading", loaded: 0, total: null };
  });

  useEffect(() => {
    const hit = recent.get(url);
    if (hit) {
      setState({ status: "ready", file: hit });
      return;
    }
    const ctl = new AbortController();
    setState({ status: "loading", loaded: 0, total: null });
    fetchPdf(url, ctl.signal, (loaded, total) => setState({ status: "loading", loaded, total }))
      .then((file) => {
        remember(url, file);
        setState({ status: "ready", file });
      })
      .catch((error: unknown) => {
        if (!ctl.signal.aborted) setState({ status: "error", error });
      });
    return () => ctl.abort();
  }, [url, attempt]);

  return { ...state, retry: () => setAttempt((a) => a + 1) };
}
