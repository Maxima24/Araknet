import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Araknet — Live status",
  description: "The three Fiber nodes behind every answer, the books, and how fast answers settle — live.",
};

import { StatusScreen } from "@/features/status/components/status-screen";

export default function StatusPage() {
  return <StatusScreen />;
}
