import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Araknet — A little perspective.",
  description: "Your balance and activity.",
};

import { ActivityScreen } from "@/features/account/components/activity-screen";

export default function ActivityPage() {
  return <ActivityScreen />;
}
