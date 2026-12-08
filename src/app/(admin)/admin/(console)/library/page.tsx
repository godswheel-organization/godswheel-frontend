import type { Metadata } from "next";
import LibraryScreen from "@/features/admin/components/library/LibraryScreen";

export const metadata: Metadata = { title: "Categories & speakers" };

export default function Page() {
  return <LibraryScreen />;
}
