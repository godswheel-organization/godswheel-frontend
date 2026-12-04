"use client";

import { useMemo, useState } from "react";
import { BookOpenText, ChevronLeft, ChevronRight } from "lucide-react";
import type { Sermon } from "@/features/sermons/types";
import { ROUTES } from "@/lib/routes";
import Button from "@/shared/ui/button/Button";
import ChipButton from "@/shared/ui/chip/ChipButton";
import Sheet from "@/shared/ui/modal/Sheet";
import { useGetChapterQuery } from "../api/bibleApi";
import { adjacentChapter, type BibleBook } from "../lib/books";
import { readPreferredVersion, savePreferredVersion } from "../lib/readingPrefs";
import { parseReference, readerHref, type BibleReference } from "../lib/reference";
import { findVersion, type BibleVersionId } from "../lib/versions";
import ChapterText from "./ChapterText";
import VersionSwitch from "./VersionSwitch";

interface BibleSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sermon: Sermon;
  // Goes to the full reader (the player closes first, so the page shows; the sermon keeps playing).
  onOpenReader: (href: string) => void;
}

// The passages a sermon draws on, read in full without leaving the player: each passage's whole chapter, the
// passage picked out and scrolled to, with the chapters either side a tap away.
export default function BibleSheet({ open, onOpenChange, sermon, onOpenReader }: BibleSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Bible" subtitle={`${sermon.title} · ${sermon.preacher}`} tall>
      <SermonPassages sermon={sermon} onOpenReader={onOpenReader} />
    </Sheet>
  );
}

// Mounts with the sheet, so it always opens on the sermon's main passage.
function SermonPassages({ sermon, onOpenReader }: { sermon: Sermon; onOpenReader: (href: string) => void }) {
  const passages = useMemo(() => {
    const cited = [sermon.scripture, ...(sermon.scriptureRefs ?? [])].filter((ref): ref is string => Boolean(ref));
    const parsed = new Map<string, BibleReference>();
    for (const label of cited) {
      const reference = parseReference(label);
      if (reference && !parsed.has(label)) parsed.set(label, reference);
    }
    return [...parsed].map(([label, reference]) => ({ label, reference }));
  }, [sermon.scripture, sermon.scriptureRefs]);

  // A sermon started from a list gets its passages a moment after it starts (see PlaybackEngine), or none at all.
  if (passages.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <p className="rounded-2xl bg-ink/40 p-5 text-muted">This sermon doesn&rsquo;t list its passages yet.</p>
        <Button type="button" variant="secondary" onClick={() => onOpenReader(ROUTES.bible)} startIcon={<BookOpenText className="size-5" aria-hidden />}>
          Open the Bible
        </Button>
      </div>
    );
  }
  return <PassageReader passages={passages} onOpenReader={onOpenReader} />;
}

interface PassageReaderProps {
  passages: { label: string; reference: BibleReference }[];
  onOpenReader: (href: string) => void;
}

function PassageReader({ passages, onOpenReader }: PassageReaderProps) {
  const [pickedLabel, setPickedLabel] = useState(passages[0].label);
  const picked = passages.find((passage) => passage.label === pickedLabel) ?? passages[0];
  // Where the sheet is reading: the picked passage's chapter, until the arrows move it on.
  const [place, setPlace] = useState<{ book: BibleBook; chapter: number }>(picked.reference);
  const [version, setVersion] = useState<BibleVersionId>(readPreferredVersion);
  const { data: chapter, isFetching, isError } = useGetChapterQuery({ version, book: place.book.slug, chapter: place.chapter });

  // The passage's verses are picked out only on its own chapter.
  const onPassageChapter = place.book === picked.reference.book && place.chapter === picked.reference.chapter;
  const previous = adjacentChapter(place.book, place.chapter, -1);
  const next = adjacentChapter(place.book, place.chapter, 1);

  const pick = (label: string) => {
    const passage = passages.find((candidate) => candidate.label === label);
    if (!passage) return;
    setPickedLabel(label);
    setPlace(passage.reference);
  };

  const changeVersion = (id: BibleVersionId) => {
    setVersion(id);
    savePreferredVersion(id);
  };

  const here: BibleReference = onPassageChapter ? picked.reference : { book: place.book, chapter: place.chapter };

  return (
    <>
      {passages.length > 1 && (
        <section aria-labelledby="in-this-sermon" className="shrink-0">
          <h3 id="in-this-sermon" className="text-sm text-muted">
            In this sermon
          </h3>
          <ul className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:-mx-6 md:px-6">
            {passages.map(({ label }) => (
              <li key={label}>
                <ChipButton pressed={label === picked.label} onClick={() => pick(label)}>
                  {label}
                </ChipButton>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-4 flex shrink-0 items-center justify-between gap-3 border-b border-border pb-3">
        <h3 className="truncate text-lg font-semibold text-foreground" aria-live="polite">
          {place.book.name} {place.chapter}
        </h3>
        <VersionSwitch value={version} onChange={changeVersion} />
      </div>

      {/* Its own scroll, so the controls above and below stay put. A new chapter starts at its top. */}
      <div key={`${version}/${place.book.slug}/${place.chapter}`} className="-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-3">
        <ChapterText
          chapter={chapter}
          isLoading={isFetching}
          isError={isError}
          highlight={onPassageChapter ? picked.reference.verses : undefined}
          size="small"
          notice={findVersion(version)?.notice}
        />
      </div>

      <div className="flex shrink-0 items-center gap-3 border-t border-border pt-4">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="size-11 shrink-0 p-0"
          disabled={!previous}
          onClick={() => previous && setPlace(previous)}
          aria-label={previous ? `Previous chapter, ${previous.book.name} ${previous.chapter}` : "Previous chapter"}
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Button>
        <Button type="button" size="sm" className="flex-1" onClick={() => onOpenReader(readerHref(version, here))}>
          Open in Bible
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="size-11 shrink-0 p-0"
          disabled={!next}
          onClick={() => next && setPlace(next)}
          aria-label={next ? `Next chapter, ${next.book.name} ${next.chapter}` : "Next chapter"}
        >
          <ChevronRight className="size-5" aria-hidden />
        </Button>
      </div>
    </>
  );
}
