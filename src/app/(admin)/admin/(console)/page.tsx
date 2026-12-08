import type { Metadata } from "next";
import Dashboard from "@/features/admin/components/dashboard/Dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default function Page() {
  return <Dashboard />;
}
