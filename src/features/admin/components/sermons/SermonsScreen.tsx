"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus, Search, Upload, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useDebouncedValue } from "@/shared/hooks/useDebouncedValue";
import { useGetAdminCategoriesQuery, useGetAdminSermonsQuery, useGetAdminSpeakersQuery } from "../../api/adminApi";
import { plural } from "../../lib/format";
import { ADMIN_ROUTES } from "../../lib/routes";
import type { MissingInfo, SermonStatusFilter } from "../../types";
import PageHeader from "../ui/PageHeader";
import { PillLinks, type Pill } from "../ui/Pills";
import { Select } from "../ui/fields";
import Pagination from "../ui/Pagination";
import { ErrorPanel } from "../ui/states";
import { inputBase, primaryButton, secondaryButton } from "../ui/styles";
import BulkBar from "./BulkBar";
import BulkUploadDialog from "./BulkUploadDialog";
import SermonTable from "./SermonTable";

// "missing" has no tab: the dashboard's Needs attention links still open the list filtered by it.
const STATUSES: SermonStatusFilter[] = ["all", "published", "draft", "scheduled", "missing"];
const MISSING: Record<MissingInfo, string> = { category: "no category", thumbnail: "no thumbnail", description: "placeholder or no description" };

// Every sermon, published or not: status tabs, search and filters (all in the URL), a bulk-action bar for the
// ticked rows, and the table.
export default function SermonsScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const status = (STATUSES.find((s) => s === searchParams.get("status")) ?? "all") as SermonStatusFilter;
  const missingParam = searchParams.get("missing") as MissingInfo | null;
  const missing = status === "missing" && missingParam && missingParam in MISSING ? missingParam : undefined;
  const speakerId = searchParams.get("speaker") ?? "";
  const categoryId = searchParams.get("category") ?? "";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);

  // The search box updates the URL a moment after typing stops.
  const [typed, setTyped] = useState(searchParams.get("q") ?? "");
  const q = useDebouncedValue(typed, 300);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [uploadOpen, setUploadOpen] = useState(false);

  const query = { status, missing, q, speakerId: speakerId || undefined, categoryId: categoryId || undefined, page };
  const { data, isFetching, isLoading, error, refetch } = useGetAdminSermonsQuery(query);
  const { data: speakers = [] } = useGetAdminSpeakersQuery();
  const { data: categories = [] } = useGetAdminCategoriesQuery();

  // A new filter clears the ticks (they'd be on rows no longer shown) and goes back to page 1.
  const [filterKey, setFilterKey] = useState("");
  const currentKey = JSON.stringify([status, missing, q, speakerId, categoryId]);
  if (filterKey !== currentKey) {
    setFilterKey(currentKey);
    if (selected.size) setSelected(new Set());
  }

  const hrefWith = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    if (!("page" in changes)) params.delete("page");
    const text = params.toString();
    return text ? `${pathname}?${text}` : pathname;
  };
  const go = (changes: Record<string, string | null>) => router.replace(hrefWith(changes), { scroll: false });

  // Keeps the typed search in the URL (and drops back to page 1).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if ((params.get("q") ?? "") === q.trim()) return;
    if (q.trim()) params.set("q", q.trim());
    else params.delete("q");
    params.delete("page");
    const text = params.toString();
    router.replace(text ? `${pathname}?${text}` : pathname, { scroll: false });
  }, [q, pathname, router]);

  const counts = data?.counts;
  const pills: Pill<SermonStatusFilter>[] = [
    { value: "all", label: "All", count: counts?.all },
    { value: "published", label: "Published", count: counts?.published },
    { value: "draft", label: "Drafts", count: counts?.draft },
    { value: "scheduled", label: "Scheduled", count: counts?.scheduled },
  ];

  const items = data?.items ?? [];
  const allOnPageSelected = items.length > 0 && items.every((item) => selected.has(item.id));
  const toggleAll = () =>
    setSelected((current) => {
      const next = new Set(current);
      for (const item of items) {
        if (allOnPageSelected) next.delete(item.id);
        else next.add(item.id);
      }
      return next;
    });
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // A deleted sermon leaves the selection, so the bulk bar never acts on it.
  const forget = (id: string) =>
    setSelected((current) => {
      if (!current.has(id)) return current;
      const next = new Set(current);
      next.delete(id);
      return next;
    });

  return (
    <>
      <PageHeader
        title="Sermons"
        subtitle={counts ? `${plural(counts.all, "sermon")} · ${plural(speakers.length, "speaker")}` : " "}
        actions={
          <>
            <button type="button" onClick={() => setUploadOpen(true)} className={secondaryButton}>
              <Upload className="size-4.5" aria-hidden />
              Bulk upload
            </button>
            <Link href={ADMIN_ROUTES.newSermon} className={primaryButton}>
              <Plus className="size-4.5" strokeWidth={2} aria-hidden />
              Upload sermon
            </Link>
          </>
        }
      />

      <PillLinks label="Sermon status" pills={pills} active={status} href={(value) => hrefWith({ status: value === "all" ? null : value, missing: null })} />

      {missing && (
        <p className="-mt-2 flex flex-wrap items-center gap-2 text-sm text-muted sm:-mt-4">
          Showing sermons with {MISSING[missing]}.
          <Link href={hrefWith({ status: null, missing: null })} scroll={false} className="inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-4">
            <X className="size-3.5" aria-hidden />
            Show all sermons
          </Link>
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] md:gap-5">
        <label className="relative">
          <span className="sr-only">Search sermons</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-gray-500" aria-hidden />
          <input
            type="search"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="Search by title, description or passage"
            className={cn(inputBase, "pl-11")}
          />
        </label>
        <Select aria-label="Speaker" value={speakerId} onChange={(event) => go({ speaker: event.target.value || null })}>
          <option value="">All speakers</option>
          {speakers.map((speaker) => (
            <option key={speaker.id} value={speaker.id}>
              {speaker.name}
            </option>
          ))}
        </Select>
        <Select aria-label="Category" value={categoryId} onChange={(event) => go({ category: event.target.value || null })}>
          <option value="">All categories</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
      </div>

      {selected.size > 0 && (
        <BulkBar
          ids={[...selected]}
          sermons={items.filter((item) => selected.has(item.id))}
          categories={categories}
          speakers={speakers}
          onDone={() => setSelected(new Set())}
        />
      )}

      {error ? (
        <ErrorPanel error={error} onRetry={() => void refetch()} />
      ) : (
        <div className="overflow-hidden rounded-[20px] border border-border bg-surface">
          <SermonTable
            sermons={items}
            loading={isLoading}
            categories={categories}
            speakers={speakers}
            selected={selected}
            allSelected={allOnPageSelected}
            onToggle={toggle}
            onToggleAll={toggleAll}
            onDeleted={forget}
          />
          {data && (
            <Pagination
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              totalPages={data.totalPages}
              updating={isFetching && !isLoading}
              onPage={(page) => go({ page: String(page) })}
            />
          )}
        </div>
      )}

      <BulkUploadDialog open={uploadOpen} onOpenChange={setUploadOpen} />
    </>
  );
}
