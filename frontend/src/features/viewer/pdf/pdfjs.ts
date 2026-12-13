/* pdf.js, loaded only in the browser and only when a PDF is opened — it
   never runs during server rendering and stays out of the chat bundle. Its
   worker and data files are resolved by the bundler (new URL + import.meta.url),
   which works the same under `next dev` and in the production build. */

export type PdfJs = typeof import("pdfjs-dist");

/* The files pdf.js asks for by name. In a browser it draws the standard
   fonts with the system's own, except Symbol and Dingbats, which it needs
   from us; the two image decoders are for scanned pages (JPEG 2000, JBIG2).
   Listed one by one so the bundler can see and ship each of them. */
function assetUrl(kind: string, filename: string): URL | null {
  if (kind === "wasmUrl" && filename === "openjpeg.wasm") return new URL("pdfjs-dist/wasm/openjpeg.wasm", import.meta.url);
  if (kind === "wasmUrl" && filename === "jbig2.wasm") return new URL("pdfjs-dist/wasm/jbig2.wasm", import.meta.url);
  if (kind === "standardFontDataUrl" && filename === "FoxitSymbol.pfb")
    return new URL("pdfjs-dist/standard_fonts/FoxitSymbol.pfb", import.meta.url);
  if (kind === "standardFontDataUrl" && filename === "FoxitDingbats.pfb")
    return new URL("pdfjs-dist/standard_fonts/FoxitDingbats.pfb", import.meta.url);
  return null;
}

/* Handed to getDocument as its BinaryDataFactory: pdf.js asks by name, we
   fetch from our own origin only. Anything not on the list is refused and
   pdf.js carries on without it. */
export class PdfAssets {
  async fetch({ kind, filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const url = assetUrl(kind, String(filename));
    if (!url) throw new Error(`pdf asset not shipped: ${kind} ${filename}`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`pdf asset ${res.status}: ${filename}`);
    return new Uint8Array(await res.arrayBuffer());
  }
}

let loading: Promise<PdfJs> | null = null;

export function loadPdfjs(): Promise<PdfJs> {
  if (!loading) {
    const next = import("pdfjs-dist").then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
      return pdfjs;
    });
    // a failed load (offline, a stale chunk) is tried again on the next open
    next.catch(() => {
      if (loading === next) loading = null;
    });
    loading = next;
  }
  return loading;
}

/* 100% zoom: a PDF point (1/72 in) drawn at CSS size (1/96 in). */
export const CSS_UNITS = 96 / 72;
