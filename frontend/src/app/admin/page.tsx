import type { Metadata } from "next";
import { AdminConsole } from "@/features/admin/components/admin-console";

export const metadata: Metadata = {
  title: "Araknet — Operator",
};

export default function AdminPage() {
  return <AdminConsole />;
}
