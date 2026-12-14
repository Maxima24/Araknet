"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { useReferralCapture } from "@/features/account/referral";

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
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
