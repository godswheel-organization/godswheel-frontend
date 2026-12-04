"use client";

import { useSyncExternalStore } from "react";
import { BookOpenText } from "lucide-react";
import Chip from "@/shared/ui/chip/Chip";
import ChipRow from "@/shared/ui/chip/ChipRow";
import { readPreferredVersion } from "../lib/readingPrefs";
import { parseReference, readerHref } from "../lib/reference";
import { DEFAULT_VERSION } from "../lib/versions";

const noSubscribe = () => () => {};

// A sermon's passages as chips that open them in the in-app Bible, in the version the listener last chose
// (the server can't know it, so it renders the default and the browser swaps it in). References the reader
// can't place are left out.
export default function PassageChips({ references, className }: { references: string[]; className?: string }) {
  const version = useSyncExternalStore(noSubscribe, readPreferredVersion, () => DEFAULT_VERSION);
  const passages = [...new Set(references)]
    .map((label) => ({ label, reference: parseReference(label) }))
    .filter((passage) => passage.reference !== null);
  if (passages.length === 0) return null;

  return (
    <ChipRow label="Passages" className={className}>
      {passages.map(({ label, reference }) => (
        <li key={label}>
          {/* The book marks these apart from the category chips beside them. */}
          <Chip href={readerHref(version, reference!)}>
            <BookOpenText className="mr-1.5 size-4 text-brand-500" aria-hidden />
            {label}
          </Chip>
        </li>
      ))}
    </ChipRow>
  );
}
