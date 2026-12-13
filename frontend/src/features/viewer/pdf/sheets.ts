import type { PDFDocumentProxy, PDFPageProxy, RenderTask, TextLayer } from "pdfjs-dist";
import type { PdfJs } from "@/features/viewer/pdf/pdfjs";
import { safeHttpUrl } from "@/lib/links";

/* The pages of one PDF, drawn by hand. Every page has a fixed-size shell from
   the start, so the scrollbar is honest at once; a page is only drawn when it
   comes near the view — canvas at the screen's pixel density, then a text
   layer for selecting and copying, then its links — and pages far from view
   give their canvases back, so a 200-page document costs what a few pages
   cost. */

export interface LinkTarget {
  index: number; // 0-based page
  top?: number; // PDF y of the destination, when the link names one
}

export interface SheetHooks {
  /* an http(s) link inside the PDF: plain click opens it in the panel */
  openExternal: (url: string) => void;
  /* a link to somewhere inside this document */
  goTo: (target: LinkTarget) => void;
}

interface Sheet {
  index: number;
  el: HTMLElement;
  page?: PDFPageProxy;
  canvas?: HTMLCanvasElement;
  drawnAt: number; // the scale its canvas was drawn at; 0 = none
  task?: RenderTask;
  text?: HTMLDivElement;
  textLayer?: TextLayer;
  links?: HTMLDivElement;
  near: boolean;
}

/* the largest canvas we draw: past this the page is drawn a little softer
   rather than taking more memory than a phone has to give */
const MAX_CANVAS_PIXELS = 12_000_000;
const REDRAW_SETTLE_MS = 140;

const NAMED_ACTIONS = new Set(["NextPage", "PrevPage", "FirstPage", "LastPage"]);

export class SheetController {
  private sheets: Sheet[] = [];
  private scale = 1;
  private near?: IntersectionObserver;
  private far?: IntersectionObserver;
  private redraw?: ReturnType<typeof setTimeout>;
  private pumping = false;
  private dead = false;
  private root?: HTMLElement;

  constructor(
    private readonly pdfjs: PdfJs,
    private readonly doc: PDFDocumentProxy,
    private readonly hooks: SheetHooks,
  ) {}

  /* scale = zoom × CSS units: the factor from PDF points to CSS pixels */
  attach(root: HTMLElement, shells: HTMLElement[], scale: number) {
    this.root = root;
    this.scale = scale;
    this.sheets = shells.map((el, index) => ({ index, el, drawnAt: 0, near: false }));
    // drawn when within a screen of the view; let go when three screens away
    this.near = new IntersectionObserver((entries) => this.onNear(entries), { root, rootMargin: "100% 0px" });
    this.far = new IntersectionObserver((entries) => this.onFar(entries), { root, rootMargin: "300% 0px" });
    for (const s of shells) {
      this.near.observe(s);
      this.far.observe(s);
    }
  }

  setScale(scale: number) {
    if (scale === this.scale) return;
    this.scale = scale;
    // the canvases stretch with their shells right away; they are redrawn
    // sharp once the zoom (or a panel drag) settles
    clearTimeout(this.redraw);
    this.redraw = setTimeout(() => this.pump(), REDRAW_SETTLE_MS);
  }

  destroy() {
    this.dead = true;
    clearTimeout(this.redraw);
    this.near?.disconnect();
    this.far?.disconnect();
    for (const s of this.sheets) this.release(s);
    this.sheets = [];
  }

  private sheetOf(el: Element): Sheet | undefined {
    const i = Number((el as HTMLElement).dataset.index);
    return this.sheets[i]?.el === el ? this.sheets[i] : undefined;
  }

  private onNear(entries: IntersectionObserverEntry[]) {
    let wanted = false;
    for (const e of entries) {
      const s = this.sheetOf(e.target);
      if (!s) continue;
      s.near = e.isIntersecting;
      if (s.near) wanted = true;
    }
    if (wanted) void this.pump();
  }

  private onFar(entries: IntersectionObserverEntry[]) {
    for (const e of entries) {
      const s = this.sheetOf(e.target);
      if (s && !e.isIntersecting) {
        s.near = false;
        this.release(s);
      }
    }
  }

  /* one page at a time, always the one nearest the middle of the view */
  private async pump() {
    if (this.pumping || this.dead) return;
    this.pumping = true;
    try {
      for (;;) {
        const next = this.nextToDraw();
        if (!next || this.dead) break;
        await this.draw(next).catch((e: unknown) => {
          // a page that left the view mid-drawing was cancelled on purpose
          if ((e as { name?: string })?.name === "RenderingCancelledException") return;
          console.debug("pdf page", next.index + 1, e);
          next.drawnAt = -1; // don't spin on a page that can't be drawn
        });
      }
    } finally {
      this.pumping = false;
    }
  }

  private nextToDraw(): Sheet | undefined {
    const root = this.root;
    if (!root) return undefined;
    const mid = root.scrollTop + root.clientHeight / 2;
    let best: Sheet | undefined;
    let bestDist = Infinity;
    for (const s of this.sheets) {
      if (!s.near || s.drawnAt === this.scale || s.drawnAt === -1) continue;
      const d = Math.abs(s.el.offsetTop + s.el.offsetHeight / 2 - mid);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    return best;
  }

  private async draw(s: Sheet) {
    const page = (s.page ??= await this.doc.getPage(s.index + 1));
    if (!s.near || this.dead) return;
    const scale = this.scale;
    const viewport = page.getViewport({ scale });
    const dpr = window.devicePixelRatio || 1;
    const out = Math.min(dpr, Math.sqrt(MAX_CANVAS_PIXELS / (viewport.width * viewport.height)));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width * out));
    canvas.height = Math.max(1, Math.floor(viewport.height * out));
    canvas.setAttribute("aria-hidden", "true");
    const task = page.render({
      canvas,
      viewport,
      transform: out !== 1 ? [out, 0, 0, out, 0, 0] : undefined,
      annotationMode: this.pdfjs.AnnotationMode.ENABLE,
    });
    s.task = task;
    try {
      await task.promise;
    } finally {
      if (s.task === task) s.task = undefined;
    }
    if (!s.near || this.dead) {
      canvas.width = canvas.height = 0;
      return;
    }
    // swap only when the new drawing is complete: zooming never flashes white
    const old = s.canvas;
    s.el.prepend(canvas);
    if (old) {
      old.remove();
      old.width = old.height = 0;
    }
    s.canvas = canvas;
    s.drawnAt = scale;
    s.el.classList.add("drawn");

    if (!s.text) await this.addText(s, page, viewport);
    if (!s.links && s.near && !this.dead) await this.addLinks(s, page);
  }

  private async addText(s: Sheet, page: PDFPageProxy, viewport: ReturnType<PDFPageProxy["getViewport"]>) {
    const div = document.createElement("div");
    div.className = "textLayer";
    s.text = div;
    s.el.append(div);
    const layer = new this.pdfjs.TextLayer({
      // normalized: copied text reads "defines", not the ligature glyph "deﬁnes"
      textContentSource: page.streamTextContent({ includeMarkedContent: true }),
      container: div,
      viewport,
    });
    s.textLayer = layer;
    try {
      await layer.render();
    } catch {
      /* cancelled because the page left the view: nothing to keep */
    }
  }

  private async addLinks(s: Sheet, page: PDFPageProxy) {
    const annotations = (await page.getAnnotations({ intent: "display" })) as Array<Record<string, unknown>>;
    if (!s.near || this.dead) return;
    const base = page.getViewport({ scale: 1 });
    const layer = document.createElement("div");
    layer.className = "pdf-links";
    for (const a of annotations) {
      if (a.subtype !== "Link" || !Array.isArray(a.rect)) continue;
      const el = this.linkFor(a);
      if (!el) continue;
      const [rx1, ry1, rx2, ry2] = a.rect as number[];
      const [x1, y1] = base.convertToViewportPoint(rx1, ry1) as number[];
      const [x2, y2] = base.convertToViewportPoint(rx2, ry2) as number[];
      const left = Math.min(x1, x2);
      const top = Math.min(y1, y2);
      el.style.left = `${(100 * left) / base.width}%`;
      el.style.top = `${(100 * top) / base.height}%`;
      el.style.width = `${(100 * Math.abs(x2 - x1)) / base.width}%`;
      el.style.height = `${(100 * Math.abs(y2 - y1)) / base.height}%`;
      layer.append(el);
    }
    s.links = layer;
    if (layer.childElementCount) s.el.append(layer);
  }

  /* Links do only safe things: http(s) opens in our panel (a new tab with a
     modifier key), internal links move within the document, and anything
     else — scripts, launch actions, other schemes — is not a link here. */
  private linkFor(a: Record<string, unknown>): HTMLAnchorElement | null {
    const el = document.createElement("a");
    el.className = "pdf-link";
    const url = typeof a.url === "string" ? safeHttpUrl(a.url) : null;
    if (url) {
      el.href = url;
      el.target = "_blank";
      el.rel = "noopener noreferrer";
      el.title = url;
      el.addEventListener("click", (ev) => {
        if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return; // the browser's new tab
        ev.preventDefault();
        this.hooks.openExternal(url);
      });
      return el;
    }
    const dest = a.dest;
    const action = typeof a.action === "string" && NAMED_ACTIONS.has(a.action) ? a.action : null;
    if (!dest && !action) return null;
    el.href = "#";
    el.setAttribute("role", "link");
    el.setAttribute("aria-label", action ? actionLabel(action) : "Go to the linked section");
    el.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (action) {
        this.hooks.goTo(this.actionTarget(action));
        return;
      }
      void this.resolve(dest).then((t) => t && this.hooks.goTo(t));
    });
    return el;
  }

  private current(): number {
    const root = this.root;
    if (!root) return 0;
    const y = root.scrollTop + root.clientHeight * 0.25;
    let i = 0;
    for (const s of this.sheets) {
      if (s.el.offsetTop <= y) i = s.index;
      else break;
    }
    return i;
  }

  private actionTarget(action: string): LinkTarget {
    const last = this.sheets.length - 1;
    const at = this.current();
    if (action === "FirstPage") return { index: 0 };
    if (action === "LastPage") return { index: last };
    if (action === "NextPage") return { index: Math.min(last, at + 1) };
    return { index: Math.max(0, at - 1) };
  }

  private async resolve(dest: unknown): Promise<LinkTarget | null> {
    try {
      const explicit = typeof dest === "string" ? await this.doc.getDestination(dest) : dest;
      if (!Array.isArray(explicit) || explicit.length < 2) return null;
      const ref = explicit[0] as unknown;
      const index =
        ref && typeof ref === "object"
          ? await this.doc.getPageIndex(ref as Parameters<PDFDocumentProxy["getPageIndex"]>[0])
          : Number.isInteger(ref)
            ? (ref as number)
            : -1;
      if (index < 0 || index >= this.sheets.length) return null;
      const mode = (explicit[1] as { name?: string } | null)?.name;
      const top = mode === "XYZ" ? explicit[3] : mode === "FitH" || mode === "FitBH" ? explicit[2] : undefined;
      return typeof top === "number" ? { index, top } : { index };
    } catch {
      return null;
    }
  }

  /* where a PDF y lands inside its page's shell, in CSS pixels */
  async offsetOf(target: LinkTarget): Promise<number> {
    if (target.top === undefined) return 0;
    const s = this.sheets[target.index];
    if (!s) return 0;
    const page = (s.page ??= await this.doc.getPage(target.index + 1));
    const [, y] = page.getViewport({ scale: this.scale }).convertToViewportPoint(0, target.top) as number[];
    return Math.max(0, y);
  }

  private release(s: Sheet) {
    s.task?.cancel();
    s.task = undefined;
    s.textLayer?.cancel();
    s.textLayer = undefined;
    s.text?.remove();
    s.text = undefined;
    s.links?.remove();
    s.links = undefined;
    if (s.canvas) {
      s.canvas.remove();
      s.canvas.width = s.canvas.height = 0; // hand the pixels back now, not at GC
      s.canvas = undefined;
    }
    s.el.classList.remove("drawn");
    if (s.drawnAt !== 0) s.page?.cleanup();
    s.drawnAt = 0;
  }
}

function actionLabel(action: string): string {
  return action === "FirstPage"
    ? "Go to the first page"
    : action === "LastPage"
      ? "Go to the last page"
      : action === "NextPage"
        ? "Go to the next page"
        : "Go to the previous page";
}
