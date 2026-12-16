import { create } from "zustand";
import { isPdfUrl } from "@/lib/links";

/* The side panel's own history. Links, PDFs and documents the AI wrote all
   open here instead of sending the user away; back and forward walk what was
   opened in this panel, and closing it starts the next visit fresh. */

export type ViewerEntry =
  // hint: the words the link was on; autoplay: a video picked from a list in the panel
  | { kind: "web"; url: string; live?: boolean; hint?: string; autoplay?: boolean }
  | { kind: "pdf"; url: string; title?: string }
  | { kind: "doc"; title: string; body: string };

const MAX_HISTORY = 40;

const same = (a: ViewerEntry | undefined, b: ViewerEntry) =>
  !!a &&
  a.kind === b.kind &&
  (a.kind === "doc" && b.kind === "doc"
    ? a.title === b.title && a.body === b.body
    : a.kind !== "doc" && b.kind !== "doc" && a.url === b.url);

interface ViewerState {
  stack: ViewerEntry[];
  index: number; // -1 = closed
  /* the panel spread over the whole chat area — kept for this visit only */
  expanded: boolean;
  setExpanded: (on: boolean) => void;
  /* Esc: an expanded panel shrinks back first; the next Esc closes it */
  escape: () => void;
  open: (entry: ViewerEntry) => void;
  /* a link: PDFs get the PDF view, everything else the reader. hint: the link's own words */
  openUrl: (url: string, hint?: string) => void;
  /* swap the current entry in place (reader said "pdf", Reader/Live toggle) */
  replace: (entry: ViewerEntry) => void;
  back: () => void;
  forward: () => void;
  close: () => void;
}

export const useViewerStore = create<ViewerState>((set, get) => ({
  stack: [],
  index: -1,
  expanded: false,

  setExpanded: (on) => set({ expanded: on }),

  escape: () => {
    const phone = typeof window !== "undefined" && window.matchMedia("(max-width: 620px)").matches;
    if (get().expanded && !phone) set({ expanded: false });
    else get().close();
  },

  open: (entry) => {
    const { stack, index } = get();
    if (same(stack[index], entry)) return;
    const next = [...stack.slice(0, index + 1), entry].slice(-MAX_HISTORY);
    set({ stack: next, index: next.length - 1 });
  },

  openUrl: (url, hint) =>
    get().open(isPdfUrl(url) ? { kind: "pdf", url } : { kind: "web", url, ...(hint ? { hint: hint.slice(0, 120) } : {}) }),

  replace: (entry) =>
    set((s) => (s.index < 0 ? s : { stack: s.stack.map((e, i) => (i === s.index ? entry : e)) })),

  back: () => set((s) => (s.index > 0 ? { index: s.index - 1 } : s)),

  forward: () => set((s) => (s.index < s.stack.length - 1 ? { index: s.index + 1 } : s)),

  close: () => set({ stack: [], index: -1 }),
}));

export const currentEntry = (s: ViewerState): ViewerEntry | null => (s.index >= 0 ? s.stack[s.index] : null);
