import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

/* The browser never talks to the backend directly: src/app/api/[...path]/route.ts
   proxies every /api/* call server-side (BACKEND_URL, default http://127.0.0.1:3001). */
export default function config(phase: string): NextConfig {
  return {
    output: "standalone",
    // keep the dev overlay badge out of the corner the user card lives in
    devIndicators: false,
    // production output lives apart from the dev server's .next, so `next build`
    // can never overwrite the files a running dev server is serving from
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? ".next" : "build",
  };
}
