"use client";

import { Fragment, useEffect, useRef } from "react";
import { cn } from "@/lib/utils/cn";
import { Skeleton, SkeletonGroup } from "@/shared/ui/skeleton/Skeleton";
import { inRange, type VerseRange } from "../lib/reference";
import type { TextSize } from "../lib/readingPrefs";
import type { BibleChapter } from "../types";

interface ChapterTextProps {
  chapter: BibleChapter | undefined;
  isLoading: boolean;
  isError: boolean;
  // The verses to pick out (a sermon's passage): tinted, and scrolled into view when the chapter loads.
  highlight?: VerseRange;
  // Verses the reader has tapped to copy or share.
  selected?: ReadonlySet<number>;
  onToggleVerse?: (verse: number) => void;
  size?: TextSize;
  // Shown under the text: the version's copyright line.
  notice?: string;
}

const SIZE_CLASS: Record<TextSize, string> = {
  small: "text-[0.9375rem] leading-relaxed",
  medium: "text-[1.0625rem] leading-[1.75] sm:text-lg",
  large: "text-xl leading-[1.75] sm:text-[1.375rem]",
};

// A chapter, one verse to a line with its number in the margin, in the reading serif.
export default function ChapterText({ chapter, isLoading, isError, highlight, selected, onToggleVerse, size = "medium", notice }: ChapterTextProps) {
  const firstHighlighted = useRef<HTMLElement | null>(null);

  // Bring the picked-out passage into view once its chapter is on screen. Two frames later, so it lands after
  // whatever else scrolls as the chapter appears: a sheet focusing its first control as it opens, or the page
  // scrolling to the top after a navigation (both happen at once when the chapter was already loaded).
  useEffect(() => {
    if (!chapter || !highlight) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => firstHighlighted.current?.scrollIntoView({ block: "center" }));
    });
    return () => cancelAnimationFrame(frame);
  }, [chapter, highlight]);

  if (isLoading && !chapter) {
    return (
      <SkeletonGroup label="Loading chapter" className="flex flex-col gap-3 py-2">
        {["w-full", "w-11/12", "w-4/5", "w-full", "w-2/3", "w-11/12", "w-3/4"].map((width, index) => (
          <Skeleton key={index} className={cn("h-4", width)} />
        ))}
      </SkeletonGroup>
    );
  }

  if (isError || !chapter) {
    return (
      <p className="rounded-2xl bg-ink/40 p-5 text-muted">
        This chapter couldn&rsquo;t be loaded. Check your connection and try again.
      </p>
    );
  }

  return (
    <div>
      <ol className={cn("font-serif text-foreground", SIZE_CLASS[size])}>
        {chapter.verses.map(([number, text]) => {
          const picked = inRange(number, highlight);
          const isSelected = selected?.has(number) ?? false;
          const content = (
            <>
              <sup className="mr-1.5 align-super font-sans text-[0.65em] font-semibold text-brand-500 not-italic">{number}</sup>
              <VerseWords text={text} />
            </>
          );
          return (
            <li
              key={number}
              id={`v${number}`}
              ref={picked && number === highlight?.start ? (element) => void (firstHighlighted.current = element) : undefined}
              className={cn(
                "-mx-2 rounded-lg px-2 py-1 transition-colors",
                picked && "bg-brand-500/12",
                isSelected && "bg-surface-raised ring-1 ring-inset ring-brand-500/40"
              )}
            >
              {onToggleVerse ? (
                // The whole verse is the button: tap to select it for copying or sharing.
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onToggleVerse(number)}
                  className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-4 focus-visible:ring-offset-background"
                >
                  {content}
                </button>
              ) : (
                content
              )}
            </li>
          );
        })}
      </ol>
      {notice && <p className="mt-8 border-t border-border pt-4 text-xs leading-relaxed text-muted">{notice}</p>}
    </div>
  );
}

// The KJV marks words its translators supplied in [brackets]: shown in italics, as printed KJV Bibles do.
function VerseWords({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]]*\])/);
  return (
    <>
      {parts.map((part, index) =>
        part.startsWith("[") && part.endsWith("]") ? (
          <i key={index}>{part.slice(1, -1)}</i>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        )
      )}
    </>
  );
}

// The verses' plain text (no [brackets]), for copying and sharing.
export const plainVerse = (text: string) => text.replace(/[[\]]/g, "");
