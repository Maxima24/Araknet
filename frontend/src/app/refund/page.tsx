import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Araknet — Unused answers, returned.",
  description: "Refund what you haven't asked.",
};

import { ActivityScreen } from "@/features/account/components/activity-screen";

export default function RefundPage() {
  return <ActivityScreen initialRefundOpen />;
}
