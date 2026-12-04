import { describe, expect, it } from "vitest";
import { adjacentChapter, bookBySlug } from "./books";
import { formatVerseRange, parseReference, parseVerseRange, readerHref, referenceLabel } from "./reference";

const short = (text: string) => {
  const reference = parseReference(text);
  return reference && { book: reference.book.name, chapter: reference.chapter, verses: reference.verses };
};

describe("parseReference", () => {
  it.each([
    ["John 3:16", { book: "John", chapter: 3, verses: { start: 16, end: 16 } }],
    ["1 Samuel 3:9-10", { book: "1 Samuel", chapter: 3, verses: { start: 9, end: 10 } }],
    ["Psalm 23", { book: "Psalms", chapter: 23, verses: undefined }],
    ["Psalms 131:1-3", { book: "Psalms", chapter: 131, verses: { start: 1, end: 3 } }],
    ["Jude", { book: "Jude", chapter: 1, verses: undefined }],
    ["Jude 3", { book: "Jude", chapter: 1, verses: { start: 3, end: 3 } }],
    ["Romans 8:28, 31", { book: "Romans", chapter: 8, verses: { start: 28, end: 31 } }],
    ["John 3:16–4:2", { book: "John", chapter: 3, verses: { start: 16, end: Infinity } }],
    ["Song of Songs 2:4", { book: "Song of Solomon", chapter: 2, verses: { start: 4, end: 4 } }],
    ["II Kings 2:11", { book: "2 Kings", chapter: 2, verses: { start: 11, end: 11 } }],
    ["matthew 5", { book: "Matthew", chapter: 5, verses: undefined }],
  ])("%s", (text, expected) => {
    expect(short(text)).toEqual(expected);
  });

  it.each(["", "Hezekiah 1:1", "John 22", "John 3:", "faith"])("rejects %j", (text) => {
    expect(parseReference(text)).toBeNull();
  });
});

describe("verse ranges in URLs", () => {
  it("round-trips one verse, a run, and to the end of the chapter", () => {
    for (const range of [{ start: 16, end: 16 }, { start: 16, end: 18 }, { start: 16, end: Infinity }]) {
      expect(parseVerseRange(formatVerseRange(range))).toEqual(range);
    }
  });

  it("ignores anything else", () => {
    for (const text of [null, "", "x", "18-16", "0", "3-x"]) expect(parseVerseRange(text)).toBeUndefined();
  });
});

describe("links and labels", () => {
  it("links a passage to the reader with its verses", () => {
    expect(readerHref("kjv", parseReference("1 Samuel 3:9-10")!)).toBe("/bible/kjv/1-samuel/3?verses=9-10");
    expect(readerHref("bsb", parseReference("Psalm 23")!)).toBe("/bible/bsb/psalms/23");
  });

  it("labels a passage, closing a to-the-end range at the chapter's last verse", () => {
    expect(referenceLabel(parseReference("John 3:16-4:2")!, 36)).toBe("John 3:16-36");
    expect(referenceLabel(parseReference("John 3")!)).toBe("John 3");
  });
});

describe("adjacentChapter", () => {
  const at = (slug: string, chapter: number, step: 1 | -1) => {
    const place = adjacentChapter(bookBySlug(slug)!, chapter, step);
    return place && `${place.book.name} ${place.chapter}`;
  };

  it("moves within a book and across books", () => {
    expect(at("john", 3, 1)).toBe("John 4");
    expect(at("malachi", 4, 1)).toBe("Matthew 1");
    expect(at("matthew", 1, -1)).toBe("Malachi 4");
  });

  it("stops at either end of the Bible", () => {
    expect(at("genesis", 1, -1)).toBeNull();
    expect(at("revelation", 22, 1)).toBeNull();
  });
});
