import type { ReactNode } from "react";
import AdminShell from "@/features/admin/components/shell/AdminShell";

// Every admin page except sign-in: the sidebar, and the signed-in check.
export default function AdminConsoleLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
