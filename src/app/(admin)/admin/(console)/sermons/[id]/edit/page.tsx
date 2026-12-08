import type { Metadata } from "next";
import SermonEditor from "@/features/admin/components/sermon-editor/SermonEditor";

export const metadata: Metadata = { title: "Edit sermon" };

export default async function Page({ params }: PageProps<"/admin/sermons/[id]/edit">) {
  const { id } = await params;
  return <SermonEditor key={id} sermonId={id} />;
}
