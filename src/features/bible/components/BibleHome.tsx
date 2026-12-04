"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, BookOpenText } from "lucide-react";
import Container from "@/shared/ui/container/Container";
import { bookBySlug, NEW_TESTAMENT, OLD_TESTAMENT, type BibleBook } from "../lib/books";
import { readLastRead, readPreferredVersion, savePreferredVersion, type LastRead } from "../lib/readingPrefs";
import { readerHref } from "../lib/reference";
import { findVersion, type BibleVersionId } from "../lib/versions";
import ChapterPicker, { BookList } from "./ChapterPicker";
import VersionSwitch from "./VersionSwitch";

const noSubscribe = () => () => {};

// localStorage can't be read on the server, so both are read once the page is in the browser. The last-read
// snapshot is compared as a string, so useSyncExternalStore gets the same value back each render.
const lastReadSnapshot = () => JSON.stringify(readLastRead());

// The Bible's front page: pick up where you left off, choose a version, or pick any book and chapter.
export default function BibleHome() {
  const savedVersion = useSyncExternalStore(noSubscribe, readPreferredVersion, () => null);
  const [chosenVersion, setChosenVersion] = useState<BibleVersionId>();
  const version = chosenVersion ?? savedVersion ?? "kjv";
  const lastRead = JSON.parse(useSyncExternalStore(noSubscribe, lastReadSnapshot, () => "null")) as LastRead | null;
  const [pickerBook, setPickerBook] = useState<BibleBook>();

  const changeVersion = (id: BibleVersionId) => {
    setChosenVersion(id);
    savePreferredVersion(id);
  };

  return (
    <Container className="py-6 md:py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[1.375rem] font-bold text-foreground sm:text-2xl md:text-3xl">Bible</h1>
        <VersionSwitch value={version} onChange={changeVersion} />
      </div>

      {lastRead && <ContinueReading lastRead={lastRead} />}

      <div className="mt-8 flex flex-col gap-8">
        <BookList title="Old Testament" books={OLD_TESTAMENT} onPick={setPickerBook} />
        <BookList title="New Testament" books={NEW_TESTAMENT} onPick={setPickerBook} />
      </div>

      <p className="mt-10 text-xs leading-relaxed text-muted">{findVersion(version)?.notice}</p>

      <ChapterPicker
        open={pickerBook !== undefined}
        onOpenChange={(open) => !open && setPickerBook(undefined)}
        version={version}
        initialBook={pickerBook}
      />
    </Container>
  );
}

function ContinueReading({ lastRead }: { lastRead: LastRead }) {
  const book = bookBySlug(lastRead.book);
  const version = findVersion(lastRead.version);
  if (!book || !version) return null;

  return (
    <Link
      href={readerHref(version.id, { book, chapter: lastRead.chapter })}
      className="mt-6 flex items-center gap-4 rounded-2xl border border-border bg-surface p-4 transition hover:bg-surface-raised"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-500/15 text-brand-500">
        <BookOpenText className="size-6" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-muted">Continue reading</span>
        <span className="block truncate text-base font-semibold text-foreground">
          {book.name} {lastRead.chapter} <span className="font-normal text-muted">· {version.label}</span>
        </span>
      </span>
      <ArrowRight className="size-5 shrink-0 text-muted" aria-hidden />
    </Link>
  );
}
