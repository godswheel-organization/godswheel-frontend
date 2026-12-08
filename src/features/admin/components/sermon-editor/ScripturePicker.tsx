"use client";

import { Plus, X } from "lucide-react";
import { useGetChapterQuery } from "@/features/bible/api/bibleApi";
import { findBook, NEW_TESTAMENT, OLD_TESTAMENT } from "@/features/bible/lib/books";
import { scriptureLabel } from "../../lib/format";
import type { AdminScripture } from "../../types";
import { Select } from "../ui/fields";
import { iconButton, smallButton } from "../ui/styles";

const range = (count: number) => Array.from({ length: count }, (_, index) => index + 1);

// Passages chosen from lists (book, chapter, verses), so every one is a real passage: Browse's book filter and the
// player's Bible sheet always find it, and "1 Samuel" or "Psalms" can never be misspelt.
export default function ScripturePicker({
  value,
  onChange,
  error,
  idPrefix = "scripture",
  compact,
}: {
  value: AdminScripture[];
  onChange: (next: AdminScripture[]) => void;
  error?: string;
  // Keeps ids apart when there are several pickers on one screen (one per file in Bulk upload).
  idPrefix?: string;
  // Leaves out the hint under the label.
  compact?: boolean;
}) {
  const update = (index: number, next: AdminScripture) => onChange(value.map((item, i) => (i === index ? next : item)));

  return (
    <fieldset className="flex flex-col gap-3" aria-describedby={error ? `${idPrefix}-error` : compact ? undefined : `${idPrefix}-hint`}>
      <div>
        <legend className="text-sm font-medium text-gray-700">Scripture</legend>
        {!compact && (
          <p id={`${idPrefix}-hint`} className="mt-0.5 text-xs text-muted">
            Picked from lists, so filters and the Bible sheet always match
          </p>
        )}
      </div>
      {value.map((passage, index) => (
        <PassageRow key={index} id={(part) => `${idPrefix}-${index}-${part}`} passage={passage} onChange={(next) => update(index, next)} onRemove={() => onChange(value.filter((_, i) => i !== index))} />
      ))}
      {error && (
        <p id={`${idPrefix}-error`} className="text-sm text-error-600">
          {error}
        </p>
      )}
      <button type="button" className={`${smallButton} self-start`} onClick={() => onChange([...value, { book: "Matthew", chapter: 1 }])}>
        <Plus className="size-4" aria-hidden />
        Add passage
      </button>
    </fieldset>
  );
}

function PassageRow({ id, passage, onChange, onRemove }: { id: (part: string) => string; passage: AdminScripture; onChange: (next: AdminScripture) => void; onRemove: () => void }) {
  const book = findBook(passage.book) ?? findBook("Matthew")!;
  // The chapter's verse count, from the app's own Bible text.
  const { data: chapter } = useGetChapterQuery({ version: "kjv", book: book.slug, chapter: passage.chapter });
  const verses = chapter?.verses.length ?? Math.max(passage.endVerse ?? 0, passage.startVerse ?? 0, 1);

  return (
    <div className="grid grid-cols-2 items-end gap-2.5 rounded-xl border border-border bg-gray-25 p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
      <label className="col-span-2 flex flex-col gap-1 sm:col-span-1">
        <span className="text-xs font-medium text-muted">Book</span>
        <Select id={id("book")} value={book.name} onChange={(event) => onChange({ book: event.target.value, chapter: 1 })}>
          <optgroup label="Old Testament">
            {OLD_TESTAMENT.map((b) => (
              <option key={b.slug}>{b.name}</option>
            ))}
          </optgroup>
          <optgroup label="New Testament">
            {NEW_TESTAMENT.map((b) => (
              <option key={b.slug}>{b.name}</option>
            ))}
          </optgroup>
        </Select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted">Chapter</span>
        <Select id={id("chapter")} value={passage.chapter} onChange={(event) => onChange({ book: book.name, chapter: Number(event.target.value) })}>
          {range(book.chapters).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted">From verse</span>
        <Select
          id={id("from")}
          value={passage.startVerse ?? ""}
          onChange={(event) => {
            const start = event.target.value ? Number(event.target.value) : undefined;
            const end = start && passage.endVerse && passage.endVerse >= start ? passage.endVerse : start;
            onChange({ book: book.name, chapter: passage.chapter, ...(start ? { startVerse: start, endVerse: end } : {}) });
          }}
        >
          <option value="">Whole chapter</option>
          {range(verses).map((n) => (
            <option key={n}>{n}</option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs font-medium text-muted">To verse</span>
        <Select
          id={id("to")}
          value={passage.endVerse ?? ""}
          disabled={!passage.startVerse}
          onChange={(event) => onChange({ ...passage, book: book.name, endVerse: Number(event.target.value) })}
        >
          {!passage.startVerse && <option value="">—</option>}
          {range(verses)
            .filter((n) => n >= (passage.startVerse ?? 1))
            .map((n) => (
              <option key={n}>{n}</option>
            ))}
        </Select>
      </label>
      <button type="button" onClick={onRemove} className={`${iconButton} col-span-2 justify-self-end sm:col-span-1 sm:mb-1`} aria-label={`Remove ${scriptureLabel(passage)}`}>
        <X className="size-5" aria-hidden />
      </button>
    </div>
  );
}
