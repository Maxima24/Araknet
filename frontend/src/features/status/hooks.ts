import { useQuery } from "@tanstack/react-query";
import { araknet } from "@/lib/data/araknet/client";
import type { StatusResponse } from "@/lib/data/types";

export const statusKey = ["status"] as const;
export const STATUS_POLL_MS = 10_000;

/* The public status of the three Fiber nodes, read every 10 seconds while
   the page is visible. The server caches it for a few seconds, so polling
   can't load the nodes. */
export function useStatus() {
  return useQuery({
    queryKey: statusKey,
    queryFn: () => araknet<StatusResponse>("/api/status"),
    refetchInterval: STATUS_POLL_MS,
    refetchIntervalInBackground: false,
    staleTime: 0,
  });
}
