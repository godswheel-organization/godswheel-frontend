import BOOKS from "./books.json";

// The 66 books in canon order, as the in-app Bible knows them. `slug` is the book's part of reader URLs and of the
// text files' paths (public/bible-data/<version>/<slug>/<chapter>.json); `code` is the book's id in the source text
// (see scripts/build-bible.mjs).
export interface BibleBook {
  slug: string;
  name: string;
  code: string;
  chapters: number;
}

export const BIBLE_BOOK_LIST: readonly BibleBook[] = BOOKS;

// Malachi is the 39th book: the rest are the New Testament.
const OLD_TESTAMENT_COUNT = 39;
export const OLD_TESTAMENT = BIBLE_BOOK_LIST.slice(0, OLD_TESTAMENT_COUNT);
export const NEW_TESTAMENT = BIBLE_BOOK_LIST.slice(OLD_TESTAMENT_COUNT);

const bySlug = new Map(BIBLE_BOOK_LIST.map((book) => [book.slug, book]));

export const bookBySlug = (slug: string): BibleBook | undefined => bySlug.get(slug.toLowerCase());

const normalise = (name: string) => name.toLowerCase().replace(/\./g, "").replace(/\s+/g, " ").trim();

// Other names sermons cite books by.
const ALIASES: Record<string, string> = {
  psalm: "psalms",
  "song of songs": "song-of-solomon",
  songs: "song-of-solomon",
  canticles: "song-of-solomon",
  revelations: "revelation",
};

const byName = new Map<string, BibleBook>(BIBLE_BOOK_LIST.map((book) => [normalise(book.name), book]));
for (const [alias, slug] of Object.entries(ALIASES)) byName.set(alias, bySlug.get(slug)!);

// "John", "psalm", "1 samuel", "Song of Songs" → the book. Roman numerals ("I Samuel") and "First" read too.
export function findBook(name: string): BibleBook | undefined {
  const key = normalise(name)
    .replace(/^(iii|third) /, "3 ")
    .replace(/^(ii|second) /, "2 ")
    .replace(/^(i|first) /, "1 ");
  return byName.get(key);
}

// The chapter before or after this one, across books (Malachi 4 → Matthew 1); null at either end of the Bible.
export function adjacentChapter(book: BibleBook, chapter: number, step: 1 | -1): { book: BibleBook; chapter: number } | null {
  const next = chapter + step;
  if (next >= 1 && next <= book.chapters) return { book, chapter: next };
  const index = BIBLE_BOOK_LIST.indexOf(book) + step;
  const neighbour = BIBLE_BOOK_LIST[index];
  if (!neighbour) return null;
  return { book: neighbour, chapter: step === 1 ? 1 : neighbour.chapters };
}
