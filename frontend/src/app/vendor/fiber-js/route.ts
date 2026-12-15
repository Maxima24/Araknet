import { readFile } from "node:fs/promises";
import { join } from "node:path";

/* The Fiber node that runs in the browser (@nervosnetwork/fiber-js): one ES module with
   its WASM inside, ~16 MB. Served straight from the installed package, so it is never
   pulled through the bundler and never copied into the repo. /wallet imports it from
   here at runtime, with the version in the query string (the cache is immutable). */

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/* Node's own module resolution, at request time, from the frontend app (the server's
   working directory). createRequire is fetched at runtime because the bundler rewrites
   a statically imported one into its own resolver, which knows no files. */
function resolveFiberJs(): string {
  const { createRequire } = process.getBuiltinModule("node:module") as typeof import("node:module");
  return createRequire(join(process.cwd(), "package.json")).resolve("@nervosnetwork/fiber-js");
}

let source: Promise<Buffer> | null = null;

export async function GET() {
  try {
    source ??= readFile(resolveFiberJs());
    const body = await source;
    return new Response(new Uint8Array(body), {
      headers: {
        "content-type": "text/javascript; charset=utf-8",
        "cache-control": "public, max-age=31536000, immutable",
        "cross-origin-resource-policy": "same-origin",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (e) {
    source = null;
    console.error("vendor/fiber-js:", e instanceof Error ? e.message : e);
    return new Response("fiber-js is not installed", { status: 500 });
  }
}
