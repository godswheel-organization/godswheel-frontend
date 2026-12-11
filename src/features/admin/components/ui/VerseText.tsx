"use client";

import { useGetChapterQuery } from "@/features/bible/api/bibleApi";
import { plainVerse } from "@/features/bible/components/ChapterText";
import { inRange, parseReference } from "@/features/bible/lib/reference";

type Passage = { status: "invalid" } | { status: "loading" } | { status: "failed" } | { status: "ready"; text: string };

// A reference's words in the KJV, e.g. "Isaiah 40:31". A whole chapter when no verses are given.
export function usePassageText(reference: string): Passage {
  const parsed = parseReference(reference);
  const { data, isLoading, isError } = useGetChapterQuery(
    { version: "kjv", book: parsed?.book.slug ?? "", chapter: parsed?.chapter ?? 1 },
    { skip: !parsed }
  );
  if (!parsed) return { status: "invalid" };
  if (isLoading) return { status: "loading" };
  if (isError || !data) return { status: "failed" };
  const verses = data.verses.filter(([number]) => !parsed.verses || inRange(number, parsed.verses));
  return { status: "ready", text: verses.map(([, words]) => plainVerse(words)).join(" ") };
}

export default function VerseText({ reference, quoted }: { reference: string; quoted?: boolean }) {
  const passage = usePassageText(reference);
  if (passage.status === "invalid") return <span className="not-italic opacity-80">That isn&rsquo;t a Bible reference.</span>;
  if (passage.status === "loading") return <span className="opacity-70">Loading…</span>;
  if (passage.status === "failed") return <span className="not-italic opacity-80">Couldn&rsquo;t load the text.</span>;
  return <>{quoted ? `“${passage.text}”` : passage.text}</>;
}
