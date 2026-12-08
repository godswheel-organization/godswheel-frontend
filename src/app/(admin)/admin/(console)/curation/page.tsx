import type { Metadata } from "next";
import CurationScreen from "@/features/admin/components/curation/CurationScreen";

export const metadata: Metadata = { title: "Home and curation" };

export default function Page() {
  return <CurationScreen />;
}
