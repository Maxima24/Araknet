import { useQuery } from "@tanstack/react-query";
import { araknet } from "@/lib/data/araknet/client";
import type { ReceiptsResponse, ReceiptRow, ReconcileResponse } from "@/lib/data/types";

export const proofKey = (userId: string) => ["proof", userId] as const;
export const receiptsKey = (userId: string) => ["receipts", userId] as const;

export interface ProofData {
  receipts: ReceiptRow[];
  recon: ReconcileResponse;
}

const fetchReceipts = async (userId: string): Promise<ReceiptRow[]> => {
  const { receipts } = await araknet<ReceiptsResponse>("/api/receipts?userId=" + encodeURIComponent(userId));
  return [...receipts].sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
};

/* Receipts and reconciliation load together; the proof area shows live data
   or says plainly that it couldn't. */
export async function fetchProofData(userId: string): Promise<ProofData> {
  const [receipts, recon] = await Promise.all([
    fetchReceipts(userId),
    araknet<ReconcileResponse>("/api/reconcile"),
  ]);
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

/* Just the ledger rows — for the answer drawer and the refund check, without
   asking the nodes to reconcile. */
export function useReceipts(userId: string, enabled = true) {
  return useQuery({
    queryKey: receiptsKey(userId),
    queryFn: () => fetchReceipts(userId),
    enabled: Boolean(userId) && enabled,
    staleTime: 0,
  });
}
