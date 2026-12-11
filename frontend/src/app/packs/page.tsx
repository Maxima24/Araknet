import type { Metadata } from "next";
import { PacksScreen } from "@/features/account/components/packs-screen";

export const metadata: Metadata = { title: "Araknet — Answer packs" };

export default function PacksPage() {
  return <PacksScreen />;
}
