import { useQuery } from "@tanstack/react-query";
import { araknet } from "@/lib/data/araknet/client";
import type { ReceiptsResponse, ReceiptRow, ReconcileResponse } from "@/lib/data/types";

export const proofKey = (userId: string) => ["proof", userId] as const;

export interface ProofData {
  receipts: ReceiptRow[];
  recon: ReconcileResponse;
}

/* Receipts and reconciliation load together; the proof area shows live data
   or says plainly that it couldn't. */
export async function fetchProofData(userId: string): Promise<ProofData> {
  const [{ receipts }, recon] = await Promise.all([
    araknet<ReceiptsResponse>("/api/receipts?userId=" + encodeURIComponent(userId)),
    araknet<ReconcileResponse>("/api/reconcile"),
  ]);
  receipts.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
  return { receipts, recon };
}

export function useProofData(userId: string) {
  return useQuery({
    queryKey: proofKey(userId),
    queryFn: () => fetchProofData(userId),
    enabled: Boolean(userId),
    staleTime: 0,
  });
}

