"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import Sheet from "@/shared/ui/modal/Sheet";
import { NEW_TESTAMENT, OLD_TESTAMENT, type BibleBook } from "../lib/books";
import { readerHref } from "../lib/reference";
import type { BibleVersionId } from "../lib/versions";

interface ChapterPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  version: BibleVersionId;
  // Opens on this book's chapters (the "All books" button goes back to the list); none: on the list of books.
  initialBook?: BibleBook;
  // Marked as where the reader is.
  current?: { book: BibleBook; chapter: number };
}

// Go to any chapter: the books, Old Testament then New, then the chosen book's chapters as a grid of numbers.
export default function ChapterPicker({ open, onOpenChange, version, initialBook, current }: ChapterPickerProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Go to a chapter" tall>
      <PickerBody version={version} initialBook={initialBook} current={current} onPicked={() => onOpenChange(false)} />
    </Sheet>
  );
}

interface PickerBodyProps extends Pick<ChapterPickerProps, "version" | "initialBook" | "current"> {
  onPicked: () => void;
}

// Mounts with the sheet, so it reopens on the book it was given.
function PickerBody({ version, initialBook, current, onPicked }: PickerBodyProps) {
  const [book, setBook] = useState<BibleBook | undefined>(initialBook);

  if (book) {
    return (
      <>
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border pb-3">
          <button
            type="button"
            onClick={() => setBook(undefined)}
            className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-muted transition hover:text-foreground"
          >
            <ChevronLeft className="size-4" aria-hidden />
            All books
          </button>
          <h3 className="truncate text-lg font-semibold text-foreground">{book.name}</h3>
        </div>
        <ol aria-label={`${book.name} chapters`} className="grid min-h-0 flex-1 auto-rows-min grid-cols-5 gap-2 overflow-y-auto overscroll-contain py-4 sm:grid-cols-6">
          {Array.from({ length: book.chapters }, (_, index) => index + 1).map((chapter) => {
            const here = current?.book === book && current.chapter === chapter;
            return (
              <li key={chapter}>
                <Link
                  href={readerHref(version, { book, chapter })}
                  onClick={onPicked}
                  aria-label={`${book.name} ${chapter}`}
                  aria-current={here ? "page" : undefined}
                  className={cn(
                    "flex aspect-square items-center justify-center rounded-xl border text-base font-medium transition",
                    here ? "border-brand-500 bg-brand-500 text-on-brand" : "border-border text-foreground hover:bg-surface-raised"
                  )}
                >
                  {chapter}
                </Link>
              </li>
            );
          })}
        </ol>
      </>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <BookList title="Old Testament" books={OLD_TESTAMENT} current={current?.book} onPick={setBook} />
      <BookList title="New Testament" books={NEW_TESTAMENT} current={current?.book} onPick={setBook} className="mt-6" />
    </div>
  );
}

interface BookListProps {
  title: string;
  books: readonly BibleBook[];
  current?: BibleBook;
  onPick: (book: BibleBook) => void;
  className?: string;
}

export function BookList({ title, books, current, onPick, className }: BookListProps) {
  const id = `books-${title.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <section aria-labelledby={id} className={className}>
      <h3 id={id} className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">
        {title}
      </h3>
      <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {books.map((book) => (
          <li key={book.slug}>
            <button
              type="button"
              onClick={() => onPick(book)}
              aria-current={book === current ? "true" : undefined}
              className={cn(
                "w-full truncate rounded-xl border px-3 py-2.5 text-left text-sm transition",
                book === current ? "border-brand-500 text-brand-500" : "border-border text-foreground hover:bg-surface-raised"
              )}
            >
              {book.name}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
