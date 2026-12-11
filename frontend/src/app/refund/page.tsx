import type { Metadata } from "next";
import { ActivityScreen } from "@/features/account/components/activity-screen";

export const metadata: Metadata = { title: "Araknet — Refund" };

export default function RefundPage() {
  return <ActivityScreen initialRefundOpen />;
}
