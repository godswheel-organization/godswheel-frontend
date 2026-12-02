import InlineSelect from "@/shared/ui/form/InlineSelect";
import { SORT_OPTIONS } from "../lib/sermonFilters";
import type { SermonSort } from "../types";

interface ResultsBarProps {
  total: number | undefined;
  sort: SermonSort;
  onSortChange: (sort: SermonSort) => void;
}

export default function ResultsBar({ total, sort, onSortChange }: ResultsBarProps) {
  return (
    <div className="flex items-center justify-end gap-4">
      {/* Not shown on screen, but still announced on change, so screen-reader users hear the effect of each filter. */}
      <p aria-live="polite" className="sr-only">
        {total === undefined ? "Loading sermons…" : `${total} ${total === 1 ? "sermon" : "sermons"}`}
      </p>
      <InlineSelect id="sermon-sort" label="Sort:" value={sort} options={SORT_OPTIONS} onChange={onSortChange} />
    </div>
  );
}
