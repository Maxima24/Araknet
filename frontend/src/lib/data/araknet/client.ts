import type { ErrorClass, Shortfall, SitePreview } from "@/lib/data/types";

/* The single typed transport. Every call goes to a relative /api/* path, which
   the catch-all route handler proxies to the backend server-side — the browser
   sees one origin. Backend errors arrive as {error:{class,message}} and are
   rethrown as a typed ApiError carrying the class, the HTTP status and, for a
   short balance, how many answers were needed and how many are left. */

export class ApiError extends Error {
  cls?: ErrorClass;
  status?: number;
  shortfall?: Shortfall;
  /** the most answers a wallet payout may carry, when the server says */
  maxAnswers?: number;
  /** reader: what the site itself said, so the panel can still show it in the person's own browser */
  site?: { status?: number; framable?: boolean; contentType?: string; preview?: SitePreview; archived?: string };
  constructor(message: string, cls?: ErrorClass, status?: number, shortfall?: Shortfall, maxAnswers?: number) {
    super(message);
    this.cls = cls;
    this.status = status;
    this.shortfall = shortfall;
    this.maxAnswers = maxAnswers;
  }
}

export interface ErrorBody {
  error?: {
    class?: ErrorClass;
    message?: string;
    need?: unknown;
    have?: unknown;
    maxAnswers?: unknown;
    siteStatus?: unknown;
    framable?: unknown;
    contentType?: unknown;
    preview?: unknown;
    archived?: unknown;
  };
}

interface CallInit {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
}

const wholeNumber = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
function sitePreview(v: unknown): SitePreview | undefined {
  if (!v || typeof v !== "object") return undefined;
  const p = v as Record<string, unknown>;
  const image = text(p.image, 2000);
  const out = {
    title: text(p.title, 200),
    description: text(p.description, 400),
    image: /^https?:\/\//i.test(image) ? image : "",
    siteName: text(p.siteName, 80),
  };
  return out.title || out.description ? out : undefined;
}

/* Turn a failed response's parsed body into the ApiError every caller expects. */
export function apiErrorFrom(status: number, data: ErrorBody): ApiError {
  const e = data.error;
  const shortfall =
    e && wholeNumber(e.need) && wholeNumber(e.have) ? { need: e.need, have: e.have } : undefined;
  const maxAnswers = e && wholeNumber(e.maxAnswers) ? e.maxAnswers : undefined;
  const err = new ApiError(e?.message || "HTTP " + status, e?.class, status, shortfall, maxAnswers);
  if (e && (typeof e.framable === "boolean" || wholeNumber(e.siteStatus) || typeof e.contentType === "string" || typeof e.archived === "string"))
    err.site = {
      status: wholeNumber(e.siteStatus) ? e.siteStatus : undefined,
      framable: typeof e.framable === "boolean" ? e.framable : undefined,
      contentType: typeof e.contentType === "string" ? e.contentType.slice(0, 80) : undefined,
      preview: sitePreview(e.preview),
      // the Internet Archive holds a copy of the page, saved at this time
      archived: typeof e.archived === "string" && /^\d{4}-\d\d-\d\dT[\d:]+Z$/.test(e.archived) ? e.archived : undefined,
    };
  return err;
}

export async function araknet<T>(path: string, init: CallInit = {}): Promise<T> {
  const { method, body, headers } = init;
  const res = await fetch(path, {
    method: method ?? (body !== undefined ? "POST" : "GET"),
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T & ErrorBody;
  if (!res.ok) {
    // Raw server detail is for the console only — never for the chat.
    console.debug("api", path, res.status, data.error);
    throw apiErrorFrom(res.status, data);
  }
  return data;
}

/* The error class a caught value carries, if any. A network failure throws a
   plain TypeError, which callers treat as transport. */
export function errorClass(e: unknown): ErrorClass | undefined {
  return e instanceof ApiError ? e.cls : undefined;
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function errorStatus(e: unknown): number | undefined {
  return e instanceof ApiError ? e.status : undefined;
}

/* The most answers a wallet payout may carry, when the server refused one. */
export function errorMaxAnswers(e: unknown): number | undefined {
  return e instanceof ApiError ? e.maxAnswers : undefined;
}

/* {need, have} when the server refused because the balance is short. */
export function errorShortfall(e: unknown): Shortfall | undefined {
  return e instanceof ApiError ? e.shortfall : undefined;
}
