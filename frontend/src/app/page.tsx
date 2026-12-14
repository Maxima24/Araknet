import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Araknet — Top AI, by the answer.",
  description:
    "Use free AI every day. When an answer matters, buy just that one from a top model — Claude, GPT or Gemini. No subscription, no card, no crypto.",
};

import { LandingScreen } from "@/features/landing/components/landing-screen";

export default function Home() {
  return <LandingScreen />;
}
