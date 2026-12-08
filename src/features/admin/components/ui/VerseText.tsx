"use client";

import { useGetChapterQuery } from "@/features/bible/api/bibleApi";
import { plainVerse } from "@/features/bible/components/ChapterText";
import { inRange, parseReference } from "@/features/bible/lib/reference";

// A reference's words in the KJV, e.g. "Isaiah 40:31". A whole chapter when no verses are given.
export default function VerseText({ reference, quoted }: { reference: string; quoted?: boolean }) {
  const parsed = parseReference(reference);
  const { data, isLoading, isError } = useGetChapterQuery(
    { version: "kjv", book: parsed?.book.slug ?? "", chapter: parsed?.chapter ?? 1 },
    { skip: !parsed }
  );
  if (!parsed) return <span className="not-italic opacity-80">That isn&rsquo;t a Bible reference.</span>;
  if (isLoading) return <span className="opacity-70">Loading…</span>;
  if (isError || !data) return <span className="not-italic opacity-80">Couldn&rsquo;t load the text.</span>;
  const verses = data.verses.filter(([number]) => !parsed.verses || inRange(number, parsed.verses));
  const text = verses.map(([, words]) => plainVerse(words)).join(" ");
  return <>{quoted ? `“${text}”` : text}</>;
}
