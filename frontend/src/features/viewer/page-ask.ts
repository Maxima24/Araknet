import { safeHttpUrl } from "@/lib/links";

/* "Ask about this page": the panel hands a question and the page it is about
   to the chat, which sends it as a normal turn and says how it went. */

export interface PageRef {
  url: string; // the page's final http(s) address
  title: string;
  host: string;
}

export type PageAskResult =
  | { kind: "answered" }
  | { kind: "refused"; message: string } // the page can't be read well enough; nothing charged
  | { kind: "held" } // not sent: busy, or the balance can't cover it (the chat explains)
  | { kind: "failed" }; // couldn't reach the web; the chat shows it with Try again

export interface PageAsker {
  ask: (question: string, page: PageRef) => Promise<PageAskResult>;
  /* the selected model and its price, shown beside the ask row */
  model: { label: string; price: number } | null;
}

/* the quick chips send exactly these questions */
export const QUICK_ASKS = [
  { label: "Summarize", question: "Summarize this page." },
  { label: "Key points", question: "What are the key points of this page?" },
  { label: "Explain simply", question: "Explain this page simply." },
] as const;

/* a saved turn's page, read back from storage: only an http(s) address counts */
export function readPageRef(raw: unknown): PageRef | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const url = typeof r.url === "string" ? safeHttpUrl(r.url) : null;
  if (!url) return undefined;
  return {
    url,
    title: typeof r.title === "string" ? r.title.slice(0, 300) : "",
    host: typeof r.host === "string" ? r.host.slice(0, 200) : "",
  };
}
