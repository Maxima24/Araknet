import { useQuery } from "@tanstack/react-query";
import { apiErrorFrom, araknet, ApiError, type ErrorBody } from "@/lib/data/araknet/client";
import type { ReaderResponse } from "@/lib/data/types";

/* The reader: GET /api/reader turns a page into a clean article (or says it
   is a PDF). Cached per URL so back/forward in the panel is instant. */
export function useReader(url: string) {
  return useQuery({
    queryKey: ["reader", url],
    queryFn: () => araknet<ReaderResponse>("/api/reader?url=" + encodeURIComponent(url)),
    staleTime: 10 * 60_000,
    gcTime: 15 * 60_000,
  });
}

export interface PdfFile {
  blob: Blob;
  name: string | null; // from content-disposition, when the server names it
}

/* PDF bytes through our own origin. Fetched rather than pointed at directly,
   so a refusal shows our error state instead of raw JSON inside the frame,
   and the blob is pinned to application/pdf whatever the network said. */
async function fetchPdf(url: string): Promise<PdfFile> {
  const res = await fetch("/api/reader/file?url=" + encodeURIComponent(url));
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as ErrorBody;
    console.debug("api", "/api/reader/file", res.status, data.error);
    throw apiErrorFrom(res.status, data);
  }
  if (!/application\/pdf/i.test(res.headers.get("content-type") ?? "")) {
    throw new ApiError("not a pdf", "refusal", 415);
  }
  const name = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(res.headers.get("content-disposition") ?? "")?.[1];
  const blob = new Blob([await res.arrayBuffer()], { type: "application/pdf" });
  let decoded: string | null = null;
  try {
    decoded = name ? decodeURIComponent(name) : null;
  } catch {
    decoded = name ?? null;
  }
  return { blob, name: decoded };
}

export function usePdfFile(url: string) {
  return useQuery({
    queryKey: ["reader-file", url],
    queryFn: () => fetchPdf(url),
    staleTime: 10 * 60_000,
    gcTime: 5 * 60_000,
  });
}
