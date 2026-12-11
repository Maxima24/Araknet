import type { ErrorClass } from "@/lib/data/types";

/* The single typed transport. Every call goes to a relative /api/* path, which
   the catch-all route handler proxies to the backend server-side — the browser
   sees one origin. Backend errors arrive as {error:{class,message}} and are
   rethrown as a typed ApiError carrying the class. */

export class ApiError extends Error {
  cls?: ErrorClass;
  constructor(message: string, cls?: ErrorClass) {
    super(message);
    this.cls = cls;
  }
}

interface ErrorBody {
  error?: { class?: ErrorClass; message?: string };
}

interface CallInit {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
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
    throw new ApiError(data.error?.message || "HTTP " + res.status, data.error?.class);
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
