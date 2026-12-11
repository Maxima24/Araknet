import type { Metadata } from "next";
import { ReceiptsScreen } from "@/features/proof/components/receipts-screen";

export const metadata: Metadata = { title: "Araknet — Proof & receipts" };

export default function ReceiptsPage() {
  return <ReceiptsScreen />;
}
