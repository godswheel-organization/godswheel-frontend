import { Suspense } from "react";
import type { Metadata } from "next";
import ReportsScreen from "@/features/admin/components/reports/ReportsScreen";

export const metadata: Metadata = { title: "Reports" };

// The tab, page and open report live in the URL (useSearchParams), so the screen renders inside Suspense.
export default function Page() {
  return (
    <Suspense>
      <ReportsScreen />
    </Suspense>
  );
}
