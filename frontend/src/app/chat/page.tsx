import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Araknet — What's on your mind?",
  description: "Ask anything. Top AI, by the answer.",
};

import { ChatScreen } from "@/features/chat/components/chat-screen";

export default function ChatPage() {
  return <ChatScreen />;
}
