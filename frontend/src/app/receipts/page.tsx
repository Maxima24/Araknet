import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Araknet — Proof, not promises.",
  description: "The optional technical view.",
};

import { ReceiptsScreen } from "@/features/proof/components/receipts-screen";

export default function ReceiptsPage() {
  return <ReceiptsScreen />;
}
