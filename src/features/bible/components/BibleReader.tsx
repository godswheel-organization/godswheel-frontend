"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ALargeSmall, ArrowLeft, ArrowRight, ChevronDown, Copy, Share2, X } from "lucide-react";
import { ROUTES } from "@/lib/routes";
import { useAppSelector } from "@/lib/store";
import { cn } from "@/lib/utils/cn";
import BackButton from "@/shared/ui/button/BackButton";
import Container from "@/shared/ui/container/Container";
import { useGetChapterQuery } from "../api/bibleApi";
import { adjacentChapter, type BibleBook } from "../lib/books";
import { readTextSize, saveLastRead, savePreferredVersion, saveTextSize, TEXT_SIZES, type TextSize } from "../lib/readingPrefs";
import { readerHref, type VerseRange } from "../lib/reference";
import type { BibleVersion } from "../lib/versions";
import type { BibleChapter } from "../types";
import ChapterPicker from "./ChapterPicker";
import ChapterText, { plainVerse } from "./ChapterText";
import VersionSwitch from "./VersionSwitch";

interface BibleReaderProps {
  version: BibleVersion;
  book: BibleBook;
  chapter: number;
  // From ?verses=: the passage to pick out (a sermon's, or a shared link's).
  highlight?: VerseRange;
}

const noSubscribe = () => () => {};

// One chapter, full page, inside the app (the mini player stays, so a sermon keeps playing while you read).
// Tap the title to jump anywhere, tap verses to copy or share them, Aa to change the text size.
export default function BibleReader({ version, book, chapter, highlight }: BibleReaderProps) {
  const router = useRouter();
  const { data, isFetching, isError } = useGetChapterQuery({ version: version.id, book: book.slug, chapter });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  // The saved size once the page is in the browser (the server can't know it), until the reader changes it here.
  const savedSize = useSyncExternalStore(noSubscribe, readTextSize, () => "medium" as const);
  const [chosenSize, setChosenSize] = useState<TextSize>();
  const size = chosenSize ?? savedSize;

  const previous = adjacentChapter(book, chapter, -1);
  const next = adjacentChapter(book, chapter, 1);

  // "Continue reading" on the Bible's front page picks up here.
  useEffect(() => {
    saveLastRead({ version: version.id, book: book.slug, chapter });
  }, [version.id, book.slug, chapter]);

  const switchVersion = (id: BibleVersion["id"]) => {
    savePreferredVersion(id);
    router.replace(readerHref(id, { book, chapter, verses: highlight }), { scroll: false });
  };

  const cycleSize = () => {
    const nextSize = TEXT_SIZES[(TEXT_SIZES.indexOf(size) + 1) % TEXT_SIZES.length];
    setChosenSize(nextSize);
    saveTextSize(nextSize);
  };

  const toggleVerse = (verse: number) =>
    setSelected((current) => {
      const updated = new Set(current);
      if (updated.has(verse)) updated.delete(verse);
      else updated.add(verse);
      return updated;
    });

  return (
    <Container className="py-4 md:py-8">
      <header className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center">
        <BackButton icon="back" label="Back" fallbackHref={ROUTES.bible} />
        <h1 className="min-w-0 text-center">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="mx-auto inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-xl px-3 font-serif text-xl text-foreground transition hover:bg-surface sm:text-2xl md:text-3xl"
          >
            <span className="truncate">
              {book.name} {chapter}
            </span>
            <span className="sr-only">. Go to another chapter</span>
            <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden />
          </button>
        </h1>
        <button
          type="button"
          onClick={cycleSize}
          aria-label={`Text size: ${size}. Change it`}
          className="flex size-11 items-center justify-center justify-self-end rounded-full border border-border text-foreground transition hover:bg-surface-raised"
        >
          <ALargeSmall className={cn(size === "small" ? "size-4" : size === "large" ? "size-6" : "size-5")} aria-hidden />
        </button>
      </header>

      <div className="mx-auto max-w-2xl">
        <div className="mt-5 flex justify-center">
          <VersionSwitch value={version.id} onChange={switchVersion} />
        </div>

        <div className="mt-6">
          <ChapterText
            chapter={data}
            isLoading={isFetching}
            isError={isError}
            highlight={highlight}
            selected={selected}
            onToggleVerse={toggleVerse}
            size={size}
            notice={version.notice}
          />
        </div>

        <nav aria-label="Chapters" className="mt-8 grid grid-cols-2 gap-3">
          {previous ? (
            <ChapterLink href={readerHref(version.id, previous)} direction="previous" label={`${previous.book.name} ${previous.chapter}`} />
          ) : (
            <span />
          )}
          {next && <ChapterLink href={readerHref(version.id, next)} direction="next" label={`${next.book.name} ${next.chapter}`} />}
        </nav>

        {selected.size > 0 && data && (
          <VerseActions
            version={version}
            book={book}
            chapter={chapter}
            data={data}
            selected={selected}
            onClear={() => setSelected(new Set())}
          />
        )}
      </div>

      <ChapterPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        version={version.id}
        initialBook={book}
        current={{ book, chapter }}
      />
    </Container>
  );
}

function ChapterLink({ href, direction, label }: { href: string; direction: "previous" | "next"; label: string }) {
  const Icon = direction === "previous" ? ArrowLeft : ArrowRight;
  return (
    <Link
      href={href}
      className={cn(
        "flex min-h-14 items-center gap-2 rounded-2xl border border-border px-4 py-3 text-sm text-foreground transition hover:bg-surface-raised",
        direction === "next" && "col-start-2 flex-row-reverse text-right"
      )}
    >
      <Icon className="size-4 shrink-0 text-muted" aria-hidden />
      <span className="min-w-0">
        <span className="block text-xs text-muted">{direction === "previous" ? "Previous" : "Next"}</span>
        <span className="block truncate font-medium">{label}</span>
      </span>
    </Link>
  );
}

interface VerseActionsProps {
  version: BibleVersion;
  book: BibleBook;
  chapter: number;
  data: BibleChapter;
  selected: ReadonlySet<number>;
  onClear: () => void;
}

// "John 3:16", "John 3:16-18", "John 3:16, 18": the selected verses, runs joined.
function selectionLabel(book: BibleBook, chapter: number, verses: number[]): string {
  const runs: string[] = [];
  let start = verses[0];
  let end = verses[0];
  for (const verse of [...verses.slice(1), Number.NaN]) {
    if (verse === end + 1) {
      end = verse;
      continue;
    }
    runs.push(start === end ? `${start}` : `${start}-${end}`);
    start = end = verse;
  }
  return `${book.name} ${chapter}:${runs.join(", ")}`;
}

// The bar that appears once verses are tapped: what's selected, Copy, Share, and clear. It stays in view above the
// bottom tabs (and the mini player, when a sermon is playing) while you scroll.
function VerseActions({ version, book, chapter, data, selected, onClear }: VerseActionsProps) {
  const playerShowing = useAppSelector((state) => Boolean(state.player.current));
  const verses = [...selected].sort((a, b) => a - b);
  const label = selectionLabel(book, chapter, verses);
  const text = data.verses
    .filter(([number]) => selected.has(number))
    .map(([, verseText]) => plainVerse(verseText))
    .join(" ");
  const quoted = `“${text}” ${label} (${version.label})`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(quoted);
      toast.success("Verse copied");
      onClear();
    } catch {
      toast.error("Couldn't copy the verse.");
    }
  };

  const share = async () => {
    const url = `${window.location.origin}${readerHref(version.id, { book, chapter, verses: { start: verses[0], end: verses.at(-1)! } })}`;
    if (!navigator.share) {
      await copy();
      return;
    }
    try {
      await navigator.share({ title: label, text: quoted, url });
      onClear();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) toast.error("Couldn't open sharing. Try again.");
    }
  };

  return (
    <div
      role="toolbar"
      aria-label="Selected verses"
      className={cn(
        "sticky z-20 mt-6 flex items-center gap-2 rounded-2xl border border-border bg-surface-raised p-2 pl-4 shadow-theme-xl",
        playerShowing
          ? "bottom-[calc(8.5rem+env(safe-area-inset-bottom)+0.75rem)] md:bottom-21"
          : "bottom-[calc(4rem+env(safe-area-inset-bottom)+0.75rem)] md:bottom-6"
      )}
    >
      <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground" aria-live="polite">
        {label}
      </p>
      <button type="button" onClick={() => void copy()} className="flex size-11 items-center justify-center rounded-xl text-foreground transition hover:bg-surface" aria-label="Copy">
        <Copy className="size-5" aria-hidden />
      </button>
      <button type="button" onClick={() => void share()} className="flex size-11 items-center justify-center rounded-xl text-foreground transition hover:bg-surface" aria-label="Share">
        <Share2 className="size-5" aria-hidden />
      </button>
      <button type="button" onClick={onClear} className="flex size-11 items-center justify-center rounded-xl text-muted transition hover:bg-surface" aria-label="Clear selection">
        <X className="size-5" aria-hidden />
      </button>
    </div>
  );
}

