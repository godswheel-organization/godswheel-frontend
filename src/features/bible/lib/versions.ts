// The translations the in-app Bible carries. Both are public domain, so their text ships with the app as static
// files (scripts/build-bible.mjs). A licensed translation (NKJV, NIV…) would come through the backend instead.
export interface BibleVersion {
  // Its part of reader URLs and of the text files' paths.
  id: "kjv" | "bsb";
  // Short label for the switch, e.g. "KJV".
  label: string;
  name: string;
  // Shown under every chapter.
  notice: string;
}

export const BIBLE_VERSIONS: readonly BibleVersion[] = [
  {
    id: "kjv",
    label: "KJV",
    name: "King James Version",
    notice: "King James Version (1769 text). Public domain. Words in italics were supplied by the translators.",
  },
  {
    id: "bsb",
    label: "BSB",
    name: "Berean Standard Bible",
    notice: "The Holy Bible, Berean Standard Bible (BSB). Dedicated to the public domain by BSB Publishing.",
  },
];

export type BibleVersionId = BibleVersion["id"];

export const DEFAULT_VERSION: BibleVersionId = "kjv";

export const findVersion = (id: string): BibleVersion | undefined =>
  BIBLE_VERSIONS.find((version) => version.id === id.toLowerCase());
