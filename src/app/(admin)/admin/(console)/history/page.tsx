import type { Metadata } from "next";
import HistoryScreen from "@/features/admin/components/history/HistoryScreen";

export const metadata: Metadata = { title: "History" };

export default function Page() {
  return <HistoryScreen />;
}
