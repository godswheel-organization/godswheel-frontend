"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils/cn";
import { Skeleton } from "@/shared/ui/skeleton/Skeleton";
import { useGetCategoriesQuery } from "../api/sermonsApi";
import { categoryStyle } from "../lib/categories";
import { parseSermonFilters } from "../lib/sermonFilters";
import type { SermonCategory } from "../types";

// Every category, these four first (as designed), then the rest in the API's order. The list scrolls on its own,
// so more categories can be added without pushing the verse card down. (Listening history lives in Library.)
const SHORTCUT_SLUGS = [
  "faith-trust",
  "prayer-worship",
  "holy-spirit",
  "spiritual-growth",
];
const PLACEHOLDER_COUNT = 4;

function ordered(categories: SermonCategory[]): SermonCategory[] {
  const picked = SHORTCUT_SLUGS.flatMap((slug) =>
    categories.filter((category) => category.slug === slug),
  );
  const rest = categories.filter((category) => !picked.includes(category));
  return [...picked, ...rest];
}

// A step smaller than the main tabs above (these are shortcuts, not destinations), with room between the rows.
const itemClasses = "flex items-center gap-3 rounded-lg px-3 py-1.5 text-[13px] leading-5 font-medium transition";
const iconClasses = "size-4 shrink-0";
const idle = "text-muted hover:bg-surface/60 hover:text-foreground";
const active = "bg-surface text-brand-500";

// The sidebar's and phone drawer's topic shortcuts into Browse. A category stays lit while Browse is filtered by it.
export default function ExploreNav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Read the way Browse reads it, so old ?topic= links light the right shortcut too.
  const activeCategory =
    pathname === ROUTES.sermons ? parseSermonFilters(new URLSearchParams(searchParams.toString())).category : undefined;
  const { data: categories } = useGetCategoriesQuery();
  // Shown in both the sidebar and the phone drawer, so the heading id must be unique per copy.
  const headingId = useId();
  // The list's bottom edge fades while there's more below, and stops fading once scrolled to the end.
  const listRef = useRef<HTMLUListElement>(null);
  const [moreBelow, setMoreBelow] = useState(false);
  const checkMoreBelow = () => {
    const list = listRef.current;
    if (list) setMoreBelow(list.scrollTop + list.clientHeight < list.scrollHeight - 2);
  };
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    checkMoreBelow();
    const observer = new ResizeObserver(checkMoreBelow);
    observer.observe(list);
    return () => observer.disconnect();
  }, [categories]);

  return (
    <nav aria-labelledby={headingId}>
      <h2
        id={headingId}
        className="px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted"
      >
        Explore
      </h2>
      {/* About four and a half rows tall (32px rows, 6px apart), three and a half on short desktop screens, so the verse
          card below still fits: the cut-off row shows there's more to scroll to. */}
      <ul
        ref={listRef}
        onScroll={checkMoreBelow}
        className={cn(
          "mt-2.5 flex max-h-[10.75rem] flex-col gap-1.5 overflow-y-auto overscroll-contain md:[@media(max-height:56.25rem)]:max-h-[8.375rem]",
          moreBelow && "mask-[linear-gradient(to_bottom,#000_calc(100%-1.75rem),transparent)]"
        )}
      >
        {!categories &&
          Array.from({ length: PLACEHOLDER_COUNT }, (_, index) => (
            <li
              key={index}
              aria-hidden
              className="flex items-center gap-3 px-3 py-1.5"
            >
              <Skeleton className="size-4 rounded-md" />
              <Skeleton className="h-3.5 w-28" />
            </li>
          ))}
        {categories &&
          ordered(categories).map((category) => {
            const { icon: Icon } = categoryStyle(category.slug);
            const isActive = activeCategory === category.slug;
            return (
              <li key={category.slug}>
                <Link
                  href={ROUTES.sermonsByCategory(category.slug)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(itemClasses, isActive ? active : idle)}
                >
                  <Icon
                    className={cn(iconClasses, "text-brand-500")}
                    strokeWidth={1.75}
                    aria-hidden
                  />
                  <span className="truncate">{category.name}</span>
                </Link>
              </li>
            );
          })}
      </ul>
    </nav>
  );
}
