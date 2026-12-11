import type { Metadata } from "next";
import { HistoryScreen } from "@/features/chat/components/history-screen";

export const metadata: Metadata = { title: "Araknet — Chats" };

export default function ChatsPage() {
  return <HistoryScreen />;
}
