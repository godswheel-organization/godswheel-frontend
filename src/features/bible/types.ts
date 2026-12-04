// One chapter's text, as public/bible-data/<version>/<book>/<chapter>.json holds it (scripts/build-bible.mjs).
// Verses keep their numbers because a translation may leave a few out.
export interface BibleChapter {
  verses: [number, string][];
}
