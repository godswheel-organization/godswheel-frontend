"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SearchX, SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import Button from "@/shared/ui/button/Button";
import Container from "@/shared/ui/container/Container";
import { useGetCategoriesQuery, useGetSermonsInfiniteQuery } from "../api/sermonsApi";
import { sermonListParams } from "../lib/apiSermon";
import { hasActiveFilters, parseSermonFilters, toSermonSearchParams } from "../lib/sermonFilters";
import type { SermonFilters } from "../types";
import ActiveFilters from "./ActiveFilters";
import FilterSheet from "./FilterSheet";
import ResultsBar from "./ResultsBar";
import SermonListItem from "./SermonListItem";
import SermonListSkeleton from "./SermonListSkeleton";
import SermonSearchInput from "./SermonSearchInput";
import CategoryChips from "./CategoryChips";

const NO_FILTERS = { category: undefined, speaker: undefined, book: undefined } as const;

interface BrowseSermonsProps {
  title: string;
}

// The sermon directory. The URL is the single source of truth for filters: every control below
// just writes a new URL, and the list re-queries from whatever the URL says.
export default function BrowseSermons({ title }: BrowseSermonsProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [sheetOpen, setSheetOpen] = useState(false);

  const filters = useMemo(() => parseSermonFilters(new URLSearchParams(searchParams.toString())), [searchParams]);
  const { data: categories, isError: categoriesFailed, refetch: refetchCategories } = useGetCategoriesQuery();
  // The API filters by category id, so a ?category= slug waits for the categories; one that isn't among them
  // matches nothing (null), without asking the API.
  const params = useMemo(
    () => {
      if (filters.category && !categories) return undefined;
      const listParams = sermonListParams(filters, categories ?? []);
      return listParams ? { ...listParams, shuffle: "true" } : listParams;
    },
    [filters, categories]
  );
  const sermons = useGetSermonsInfiniteQuery(params ?? {}, { skip: !params });
  // 422: the API couldn't read a filter (it rejects numbered books, "1 Samuel", for now). Nothing can match it.
  const unreadable = sermons.error && "status" in sermons.error && sermons.error.status === 422;
  const pages = params === null || unreadable ? [] : sermons.data?.pages;
  const data = pages && { items: pages.flatMap((page) => page.items), total: pages[0]?.total ?? 0 };
  // New filters: the previous results stay up, dimmed, until the new ones arrive.
  const refreshing = sermons.isFetching && !sermons.isFetchingNextPage && !unreadable;
  // A failed "Load more" keeps the list and says so under it; this is for when there's no list to show.
  const isError =
    (sermons.isError && !sermons.isFetchNextPageError && !unreadable) || (Boolean(filters.category) && categoriesFailed);
  const refetch = () => (sermons.isError ? sermons.refetch() : refetchCategories());

  const hrefFrom = useCallback(
    (base: SermonFilters, changes: Partial<SermonFilters>) => {
      const query = toSermonSearchParams({ ...base, ...changes }).toString();
      return query ? `${pathname}?${query}` : pathname;
    },
    [pathname]
  );
  // For links rendered now (the category chips).
  const hrefWith = (changes: Partial<SermonFilters>) => hrefFrom(filters, changes);

  // For changes that may run later than the render that created them (the search box fires 300ms after
  // the last keystroke): merge onto the URL as it is *now*, or a stale callback would undo a chip tapped
  // in the meantime. replace, not push, so typing and toggling don't fill the Back button.
  const update = (changes: Partial<SermonFilters>) => {
    const current = parseSermonFilters(new URLSearchParams(window.location.search));
    router.replace(hrefFrom(current, changes), { scroll: false });
  };

  const sheetFilterCount = [filters.category, filters.speaker, filters.book].filter(Boolean).length;
  const [headerRef, stuck] = useStuck();

  // The filters can change while the list is scrolled under the header (it's always in reach): bring the start of
  // the new results (and the applied-filter chips above them) up to just below it, rather than leave the reader partway
  // down them. Nothing moves when their start is already in view.
  const query = searchParams.toString();
  useEffect(() => {
    const header = headerRef.current;
    const next = header?.nextElementSibling;
    if (!header || !next) return;
    const under = next.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
    if (under < 0) window.scrollBy({ top: under });
  }, [query, headerRef]);

  return (
    <Container className="pb-6 md:pb-10">
      {/* The title, search, filters and categories stay put while the list scrolls under them: below the phone's top
          bar, or at the top of the window from md (where there's no top bar). The top padding is the page's own; once
          stuck, part of it tucks away (under the top bar on phones, above the window from md), leaving 1rem on phones
          and 1.5rem from md above the title. The negative margins take the background out to the page's edges, so
          cards don't show in the gutters. */}
      <div
        ref={headerRef}
        className={cn(
          "sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 border-b border-transparent bg-background px-4 pb-4 pt-6 transition-[border-color,box-shadow] sm:-mx-6 sm:px-6 md:-top-4 md:pt-10 lg:-mx-8 lg:px-8",
          // A line and a soft shadow once the list is scrolling under it (the border is always there, so nothing moves).
          stuck && "border-border/60 shadow-[0_12px_24px_-20px_rgb(0_0_0/0.8)]"
        )}
      >
        <h1 className="text-xl font-bold text-foreground md:text-3xl">{title}</h1>

        <div className="mt-6 flex items-center gap-3">
          <SermonSearchInput value={filters.q ?? ""} onSearch={(q) => update({ q })} />
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            aria-haspopup="dialog"
            aria-label={sheetFilterCount ? `Filters, ${sheetFilterCount} applied` : "Filters"}
            className="relative flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface-raised text-foreground ring-1 ring-inset ring-border transition hover:bg-gray-700"
          >
            <SlidersHorizontal className="size-5" aria-hidden />
            {sheetFilterCount > 0 && (
              <span aria-hidden className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-brand-500 text-xs font-semibold text-on-brand">
                {sheetFilterCount}
              </span>
            )}
          </button>
        </div>

        <CategoryChips
          className="mt-6"
          categories={categories}
          activeCategory={filters.category}
          hrefFor={(slug) => hrefWith({ category: slug })}
          scroll={false}
        />
      </div>

      {hasActiveFilters(filters) && (
        <ActiveFilters
          className="mt-1"
          filters={filters}
          onRemove={(filter) => update({ [filter]: undefined })}
          onClearAll={() => update(NO_FILTERS)}
        />
      )}

      <section aria-label="Results" className="mt-4">
        <ResultsBar total={refreshing ? undefined : data?.total} sort={filters.sort} onSortChange={(sort) => update({ sort })} />

        {isError && (
          <div className="mt-6 flex flex-col items-start gap-4 rounded-2xl border border-border p-6">
            <p className="text-foreground">We couldn&rsquo;t load sermons just now.</p>
            <Button variant="secondary" size="sm" onClick={() => void refetch()}>
              Try again
            </Button>
          </div>
        )}

        {!data && !isError && <SermonListSkeleton className="mt-4 lg:grid-cols-2" count={4} />}

        {data && data.items.length > 0 && (
          <>
            <ul
              aria-busy={refreshing}
              className={cn("mt-4 grid grid-cols-1 gap-3 transition-opacity lg:grid-cols-2", refreshing && "opacity-50")}
            >
              {data.items.map((sermon) => (
                <li key={sermon.id}>
                  <SermonListItem sermon={sermon} />
                </li>
              ))}
            </ul>
            {sermons.hasNextPage && (
              <div className="mt-6 flex justify-center">
                <Button
                  variant="secondary"
                  onClick={() => void sermons.fetchNextPage()}
                  disabled={sermons.isFetchingNextPage}
                  aria-label={`Load more sermons (showing ${data.items.length} of ${data.total})`}
                >
                  {sermons.isFetchingNextPage ? "Loading…" : "Load more"}
                </Button>
              </div>
            )}
            {sermons.isFetchNextPageError && (
              <p role="alert" className="mt-3 text-center text-sm text-muted">
                We couldn&rsquo;t load more just now. Try again.
              </p>
            )}
          </>
        )}

        {data && data.items.length === 0 && !refreshing && (
          <div className="mt-6 flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border px-6 py-14 text-center">
            <SearchX className="size-10 text-muted" strokeWidth={1.5} aria-hidden />
            <div>
              <p className="text-lg font-semibold text-foreground">No sermons match</p>
              <p className="mt-1 text-muted">Try another word, or loosen the filters.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => update({ ...NO_FILTERS, q: undefined })}>
              Clear search and filters
            </Button>
          </div>
        )}
      </section>

      <FilterSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        filters={{ category: filters.category, speaker: filters.speaker, book: filters.book }}
        onApply={(next) => update(next)}
      />
    </Container>
  );
}

// Whether a sticky element is stuck: its top has reached its sticky offset, so content is scrolling under it.
function useStuck() {
  const ref = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let frame = 0;
    const check = () => {
      frame = 0;
      const top = parseFloat(getComputedStyle(element).top) || 0;
      setValue(element.getBoundingClientRect().top <= top + 0.5);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    check();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, []);

  return [ref, value] as const;
}
