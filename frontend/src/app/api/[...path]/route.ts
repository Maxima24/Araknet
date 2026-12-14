import "server-only";
import { NextRequest, NextResponse } from "next/server";

/* Single server-side proxy for every /api/* call. The browser never talks to
   the backend directly; status codes and bodies pass through untouched — as
   raw bytes, so binary responses (the reader's PDFs) arrive intact. */

const BACKEND = process.env.BACKEND_URL ?? "http://127.0.0.1:3001";
// x-forwarded-for: the backend limits free starter answers per visitor address
const FORWARDED_HEADERS = ["content-type", "x-admin-token", "x-forwarded-for"];
// What the backend says about a body that the browser needs to hear verbatim.
const RETURNED_HEADERS = ["content-type", "content-disposition", "x-content-type-options", "cache-control"];
// An ask waits on the model's full answer plus settlement; long answers from slower
// models can take well over 10 s, and cutting them off shows a false failure.
const TIMEOUT_MS = 90_000;

async function proxy(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const search = new URL(req.url).search;
  const target = `${BACKEND}/api/${path.map(encodeURIComponent).join("/")}${search}`;

  const headers = new Headers();
  for (const name of FORWARDED_HEADERS) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }

  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  try {
    const res = await fetch(target, {
      method: req.method,
      headers,
      body: hasBody ? await req.arrayBuffer() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const out = new Headers();
    for (const name of RETURNED_HEADERS) {
      const value = res.headers.get(name);
      if (value) out.set(name, value);
    }
    if (!out.has("content-type")) out.set("content-type", "application/json");
    // nothing served through here should ever be content-sniffed into something else
    out.set("x-content-type-options", "nosniff");
    const noBody = res.status === 204 || res.status === 304 || req.method === "HEAD";
    const body = noBody ? null : await res.arrayBuffer();
    // the body is already whole here, so its exact length is known — and the
    // reader's PDF view uses it to show real download progress
    if (body) out.set("content-length", String(body.byteLength));
    return new NextResponse(body, { status: res.status, headers: out });
  } catch {
    return NextResponse.json(
      { error: { class: "transport", message: "backend unreachable" } },
      { status: 500 },
    );
  }
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };
