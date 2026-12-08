import type { Metadata } from "next";
import SermonEditor from "@/features/admin/components/sermon-editor/SermonEditor";

export const metadata: Metadata = { title: "Upload sermon" };

export default function Page() {
  return <SermonEditor />;
}
