import type { Metadata } from "next";
import { ActivityScreen } from "@/features/account/components/activity-screen";

export const metadata: Metadata = { title: "Araknet — Activity" };

export default function ActivityPage() {
  return <ActivityScreen />;
}
