import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BibleReader from "@/features/bible/components/BibleReader";
import { bookBySlug } from "@/features/bible/lib/books";
import { parseVerseRange } from "@/features/bible/lib/reference";
import { findVersion } from "@/features/bible/lib/versions";
import { ROUTES } from "@/lib/routes";
import { pageMetadata } from "@/lib/seo/metadata";

type Params = PageProps<"/bible/[version]/[book]/[chapter]">["params"];

// The version, book and chapter the URL names, or null for one that doesn't exist (John 22, a version we don't carry).
async function resolve(params: Params) {
  const { version: versionId, book: bookSlug, chapter: chapterText } = await params;
  const version = findVersion(versionId);
  const book = bookBySlug(bookSlug);
  const chapter = Number(chapterText);
  if (!version || !book || !/^\d+$/.test(chapterText) || chapter < 1 || chapter > book.chapters) return null;
  return { version, book, chapter };
}

export async function generateMetadata({ params }: PageProps<"/bible/[version]/[book]/[chapter]">): Promise<Metadata> {
  const place = await resolve(params);
  if (!place) return {};
  const { version, book, chapter } = place;
  return pageMetadata({
    title: `${book.name} ${chapter} (${version.label})`,
    description: `${book.name} chapter ${chapter} in the ${version.name}.`,
    path: ROUTES.bibleChapter(version.id, book.slug, chapter),
  });
}

export default async function BibleChapterPage({ params, searchParams }: PageProps<"/bible/[version]/[book]/[chapter]">) {
  const place = await resolve(params);
  if (!place) notFound();
  const { verses } = await searchParams;
  const highlight = parseVerseRange(typeof verses === "string" ? verses : undefined);
  const { version, book, chapter } = place;

  // Keyed by the chapter, so a new chapter starts with nothing selected.
  return <BibleReader key={`${version.id}/${book.slug}/${chapter}`} version={version} book={book} chapter={chapter} highlight={highlight} />;
}
