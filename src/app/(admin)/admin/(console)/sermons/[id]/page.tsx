import type { Metadata } from "next";
import SermonView from "@/features/admin/components/sermon-view/SermonView";

export const metadata: Metadata = { title: "Sermon" };

export default async function Page({ params }: PageProps<"/admin/sermons/[id]">) {
  const { id } = await params;
  return <SermonView key={id} sermonId={id} />;
}
