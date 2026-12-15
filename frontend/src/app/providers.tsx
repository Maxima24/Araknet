"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useReferralCapture } from "@/features/account/referral";

/* /wallet is served cross-origin isolated (its Fiber node needs SharedArrayBuffer), and that
   blocks other sites' pages, players and media in frames. Moving on inside the app keeps the
   same document, so the first other page loads afresh as an ordinary one. Once per path, so a
   browser that stays isolated anyway can't loop. */
const LEFT_FLAG = "araknet.leftIsolation";
function useLeaveIsolation() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname || pathname === "/wallet" || typeof self === "undefined" || !self.crossOriginIsolated) return;
    try {
      if (sessionStorage.getItem(LEFT_FLAG) === pathname) return;
      sessionStorage.setItem(LEFT_FLAG, pathname);
    } catch {
      return;
    }
    window.location.reload();
  }, [pathname]);
  useEffect(() => {
    if (typeof self !== "undefined" && !self.crossOriginIsolated)
      try {
        sessionStorage.removeItem(LEFT_FLAG);
      } catch {
        /* storage blocked: nothing to clear */
      }
  }, []);
}

export function Providers({ children }: { children: React.ReactNode }) {
  /* One client per browser tab. Data is pushed into the cache by the flows
     themselves (answers carry the new balance), so nothing refetches behind
     the user's back. */
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchOnWindowFocus: false, staleTime: Infinity },
        },
      }),
  );
  useReferralCapture(); // a shop's ?r= code, kept on whichever page it lands
  useLeaveIsolation();
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
