import type { Metadata } from "next";
import { Suspense } from "react";
import SermonsScreen from "@/features/admin/components/sermons/SermonsScreen";

export const metadata: Metadata = { title: "Sermons" };

// The filters live in the URL (useSearchParams), so the screen renders inside Suspense.
export default function Page() {
  return (
    <Suspense>
      <SermonsScreen />
    </Suspense>
  );
}
