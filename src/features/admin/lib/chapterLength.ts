import { BIBLE_DATA_PATH } from "@/features/bible/api/bibleApi";
import { findBook } from "@/features/bible/lib/books";
import type { BibleChapter } from "@/features/bible/types";

// How many verses a chapter has, from the app's own Bible text (KJV): the API needs a verse range even for a whole
// chapter. Null if the book is unknown or the text can't be read.
export async function chapterLength(bookName: string, chapter: number): Promise<number | null> {
  const book = findBook(bookName);
  if (!book) return null;
  try {
    const response = await fetch(`${BIBLE_DATA_PATH}/kjv/${book.slug}/${chapter}.json`);
    if (!response.ok) return null;
    const data = (await response.json()) as BibleChapter;
    return data.verses.length || null;
  } catch {
    return null;
  }
}
