import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Araknet — More room to explore.",
  description: "Prepaid answers. No subscription.",
};

import { PacksScreen } from "@/features/account/components/packs-screen";

export default function PacksPage() {
  return <PacksScreen />;
}
