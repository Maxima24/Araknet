import "server-only";
import { NextRequest, NextResponse } from "next/server";

/* Single server-side proxy for every /api/* call. The browser never talks to
   the backend directly; status codes and JSON bodies pass through untouched. */

const BACKEND = process.env.BACKEND_URL ?? "http://127.0.0.1:3001";
const FORWARDED_HEADERS = ["content-type", "x-admin-token"];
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
      body: hasBody ? await req.text() : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return new NextResponse(await res.text(), {
      status: res.status,
      headers: { "content-type": res.headers.get("content-type") ?? "application/json" },
    });
  } catch {
    return NextResponse.json(
      { error: { class: "transport", message: "backend unreachable" } },
      { status: 500 },
    );
  }
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };
