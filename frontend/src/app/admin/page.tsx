import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Araknet — Control room.",
  description: "Operator console.",
};

import { AdminConsole } from "@/features/admin/components/admin-console";

export default function AdminPage() {
  return <AdminConsole />;
}
