import { findVersion, DEFAULT_VERSION, type BibleVersionId } from "./versions";
import { bookBySlug } from "./books";

// The reader's small memories, kept on this device: the version last chosen, the text size, and where reading
// stopped. Not account data (nothing here is personal enough to need it), so sign-out leaves them. Every read
// and write tolerates blocked storage (private mode): the reader then just starts from its defaults.

const VERSION_KEY = "godswheel_bible_version";
const SIZE_KEY = "godswheel_bible_text_size";
const LAST_READ_KEY = "godswheel_bible_last_read";

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: nothing to remember it in.
  }
}

export const readPreferredVersion = (): BibleVersionId => findVersion(read(VERSION_KEY) ?? "")?.id ?? DEFAULT_VERSION;
export const savePreferredVersion = (version: BibleVersionId) => write(VERSION_KEY, version);

export const TEXT_SIZES = ["small", "medium", "large"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

export function readTextSize(): TextSize {
  const saved = read(SIZE_KEY);
  return TEXT_SIZES.find((size) => size === saved) ?? "medium";
}
export const saveTextSize = (size: TextSize) => write(SIZE_KEY, size);

export interface LastRead {
  version: BibleVersionId;
  book: string;
  chapter: number;
}

export function readLastRead(): LastRead | null {
  try {
    const value = JSON.parse(read(LAST_READ_KEY) ?? "null") as Partial<LastRead> | null;
    const book = value?.book ? bookBySlug(value.book) : undefined;
    const version = value?.version ? findVersion(value.version) : undefined;
    const chapter = Number(value?.chapter);
    if (!book || !version || !Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters) return null;
    return { version: version.id, book: book.slug, chapter };
  } catch {
    return null;
  }
}
export const saveLastRead = (lastRead: LastRead) => write(LAST_READ_KEY, JSON.stringify(lastRead));
