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
    /* /vendor/fiber-js reads the package from node_modules at request time; listed
       here so a standalone bundle carries it too */
    outputFileTracingIncludes: {
      "/vendor/fiber-js": [
        "./node_modules/@nervosnetwork/fiber-js/package.json",
        "./node_modules/@nervosnetwork/fiber-js/dist/index.js",
      ],
    },
    async headers() {
      return [
        /* The Fiber node that runs in the browser shares memory with its workers
           (SharedArrayBuffer), which browsers only allow on a cross-origin isolated
           page. Exactly /wallet: /wallet/fund stays normal so wallet popups
           (JoyID and friends) can talk back to it. */
        {
          source: "/wallet",
          headers: [
            { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
            { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
          ],
        },
      ];
    },
  };
}
