import type { Metadata } from "next";
import BibleHome from "@/features/bible/components/BibleHome";
import { ROUTES } from "@/lib/routes";
import { pageMetadata } from "@/lib/seo/metadata";

export const metadata: Metadata = pageMetadata({
  title: "Bible",
  description: "Read the King James Version and the Berean Standard Bible in GodsWheel.",
  path: ROUTES.bible,
});

export default function BiblePage() {
  return <BibleHome />;
}
