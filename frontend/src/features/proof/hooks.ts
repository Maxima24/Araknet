import { useQuery } from "@tanstack/react-query";
import { araknet } from "@/lib/data/araknet/client";
import type { ReceiptRow, ReceiptsResponse, ReconcileResponse } from "@/lib/data/types";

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

/* One answer's ledger row, looked up by its payment hash — the preimage and
   settled status live here, not in the ask response. */
export function useReceiptRow(userId: string, paymentHash: string | undefined) {
  return useQuery({
    queryKey: ["receiptRow", paymentHash],
    queryFn: async () => {
      const { receipts } = await araknet<ReceiptsResponse>(
        "/api/receipts?userId=" + encodeURIComponent(userId),
      );
      return receipts.find((r) => r.payment_hash === paymentHash) ?? null;
    },
    enabled: Boolean(userId && paymentHash),
  });
}
