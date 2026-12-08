import { smallButton } from "./styles";

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  // A new page is loading while the old one still shows.
  updating?: boolean;
  onPage: (page: number) => void;
}

// A table's footer: where you are in the list, and Previous / Next.
export default function Pagination({ page, pageSize, total, totalPages, updating, onPage }: PaginationProps) {
  if (total === 0) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 sm:px-6">
      <p className="text-sm text-muted" aria-live="polite">
        Showing {first} to {last} of {total}
        {updating ? " · updating…" : ""}
      </p>
      <div className="flex gap-3">
        <button type="button" className={smallButton} disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </button>
        <button type="button" className={smallButton} disabled={page >= totalPages} onClick={() => onPage(page + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}
