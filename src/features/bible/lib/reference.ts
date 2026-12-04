import { ROUTES } from "@/lib/routes";
import { findBook, type BibleBook } from "./books";
import type { BibleVersionId } from "./versions";

// A passage the reader can open: a chapter, and the verses to pick out in it (none: the whole chapter).
export interface BibleReference {
  book: BibleBook;
  chapter: number;
  verses?: VerseRange;
}

export interface VerseRange {
  start: number;
  // Infinity: to the end of the chapter (a passage running into the next one, "John 3:16-4:2").
  end: number;
}

// "John 3:16", "1 Samuel 3:9-10", "Psalm 23", "Jude", "Romans 8:28, 31", "John 3:16-4:2", "Jude 1:3" → a reference;
// null for anything that isn't one. A one-chapter book cited by verse alone ("Jude 3") reads as that verse.
export function parseReference(text: string): BibleReference | null {
  const match = text
    .trim()
    .replace(/[–—]/g, "-")
    .match(/^((?:[1-3]|i{1,3}|first|second|third)?\s*[a-z][a-z.\s]*?)\s*(?:(\d+)(?:\s*[:.]\s*(\d+)((?:\s*[-,]\s*\d+(?:\s*:\s*\d+)?)*))?)?$/i);
  if (!match) return null;
  const [, name, chapterText, verseText, rest] = match;
  const book = findBook(name);
  if (!book) return null;

  if (!chapterText) return { book, chapter: 1 };
  let chapter = Number(chapterText);
  let start = verseText ? Number(verseText) : undefined;
  // "Jude 3": one chapter, so the number is a verse.
  if (book.chapters === 1 && start === undefined && chapter > 1) {
    start = chapter;
    chapter = 1;
  }
  if (chapter < 1 || chapter > book.chapters) return null;
  if (start === undefined) return { book, chapter };

  // Whatever follows the first verse: "-18", ", 31", "-4:2". The last number ends the range, unless it
  // belongs to a later chapter, in which case the range runs to the end of this one.
  let end = start;
  const parts = (rest ?? "").match(/\d+(?:\s*:\s*\d+)?/g) ?? [];
  const last = parts.at(-1);
  if (last) end = last.includes(":") ? Infinity : Math.max(start, Number(last));
  return { book, chapter, verses: { start, end } };
}

// "16-18" / "16" / "16-" (to the end) for URLs, and back.
export function formatVerseRange({ start, end }: VerseRange): string {
  if (end === start) return String(start);
  return Number.isFinite(end) ? `${start}-${end}` : `${start}-`;
}

export function parseVerseRange(text: string | null | undefined): VerseRange | undefined {
  const match = text?.match(/^(\d+)(?:-(\d*))?$/);
  if (!match) return undefined;
  const start = Number(match[1]);
  if (start < 1) return undefined;
  if (match[2] === undefined) return { start, end: start };
  const end = match[2] === "" ? Infinity : Number(match[2]);
  return start >= 1 && end >= start ? { start, end } : undefined;
}

export const inRange = (verse: number, range: VerseRange | undefined) =>
  Boolean(range && verse >= range.start && verse <= range.end);

// "John 3", "John 3:16", "John 3:16-18", "John 3:16-36" (to the end, given the chapter's last verse).
export function referenceLabel({ book, chapter, verses }: BibleReference, lastVerse?: number): string {
  const base = `${book.name} ${chapter}`;
  if (!verses) return base;
  const end = Number.isFinite(verses.end) ? verses.end : lastVerse;
  return end && end !== verses.start ? `${base}:${verses.start}-${end}` : `${base}:${verses.start}`;
}

// The reader's page for a passage.
export function readerHref(version: BibleVersionId, { book, chapter, verses }: BibleReference): string {
  const path = ROUTES.bibleChapter(version, book.slug, chapter);
  return verses ? `${path}?verses=${formatVerseRange(verses)}` : path;
}
