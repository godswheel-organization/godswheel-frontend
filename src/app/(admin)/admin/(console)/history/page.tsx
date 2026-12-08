import type { Metadata } from "next";
import { redirect } from "next/navigation";
import HistoryScreen from "@/features/admin/components/history/HistoryScreen";
import { ADMIN_FEATURES } from "@/features/admin/lib/features";
import { ADMIN_ROUTES } from "@/features/admin/lib/routes";

export const metadata: Metadata = { title: "History" };

// Held back until the next version (see ADMIN_FEATURES); until then an old link lands on the dashboard.
export default function Page() {
  if (!ADMIN_FEATURES.history) redirect(ADMIN_ROUTES.dashboard);
  return <HistoryScreen />;
}
