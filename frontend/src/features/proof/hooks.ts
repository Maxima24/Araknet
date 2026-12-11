import { araknet } from "@/lib/data/araknet/client";
import type { ReceiptRow, ReceiptsResponse, ReconcileResponse } from "@/lib/data/types";

export const proofKey = (userId: string) => ["proof", userId] as const;

export interface ProofData {
  receipts: ReceiptRow[];
  recon: ReconcileResponse;
}

/* Receipts and reconciliation load together; the panel opens on live data or
   says plainly that it couldn't. */
export async function fetchProofData(userId: string): Promise<ProofData> {
  const [{ receipts }, recon] = await Promise.all([
    araknet<ReceiptsResponse>("/api/receipts?userId=" + encodeURIComponent(userId)),
    araknet<ReconcileResponse>("/api/reconcile"),
  ]);
  receipts.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
  return { receipts, recon };
}
