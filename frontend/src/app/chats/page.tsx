import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Araknet — Every thought.",
  description: "Your conversations, kept close.",
};

import { HistoryScreen } from "@/features/chat/components/history-screen";

export default function ChatsPage() {
  return <HistoryScreen />;
}
