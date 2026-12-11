import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Araknet — Make it yours.",
  description: "Local preferences.",
};

import { SettingsScreen } from "@/features/account/components/settings-screen";

export default function SettingsPage() {
  return <SettingsScreen />;
}
