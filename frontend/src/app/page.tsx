import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Araknet — Intelligence without commitment.",
  description: "Ask anything. Get an answer. No subscription.",
};

import { LandingScreen } from "@/features/landing/components/landing-screen";

export default function Home() {
  return <LandingScreen />;
}
