import type { Metadata } from "next";
import { SettingsScreen } from "@/features/account/components/settings-screen";

export const metadata: Metadata = { title: "Araknet — Settings" };

export default function SettingsPage() {
  return <SettingsScreen />;
}
