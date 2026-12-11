import type { NextConfig } from "next";

/* The browser never talks to the backend directly: src/app/api/[...path]/route.ts
   proxies every /api/* call server-side (BACKEND_URL, default http://127.0.0.1:3001). */
const nextConfig: NextConfig = {
  output: "standalone",
  // keep the dev overlay badge out of the corner the user card lives in
  devIndicators: false,
};

export default nextConfig;
