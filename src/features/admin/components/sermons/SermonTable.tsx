import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import { formatAgo, formatDate, formatDateTime, formatMinutes } from "../../lib/format";
import { ADMIN_ROUTES } from "../../lib/routes";
import type { AdminCategory, AdminSermon, AdminSpeaker } from "../../types";
import SermonStatusBadge from "../ui/StatusFor";
import { EmptyState, RowSkeletons } from "../ui/states";
import Thumb from "../ui/Thumb";
import SermonRowMenu from "./SermonRowMenu";

// What a row says is missing, in red under the title.
export function missingLabels(sermon: AdminSermon): string[] {
  return sermon.missing.map((item) =>
    item === "category" ? "No category" : item === "thumbnail" ? "No thumbnail" : sermon.description ? "Placeholder description" : "Description not written yet"
  );
}

function dateOf(sermon: AdminSermon) {
  if (sermon.status === "draft") return `Edited ${formatAgo(sermon.updatedAt).toLowerCase()}`;
  if (sermon.status === "scheduled") return formatDateTime(sermon.publishedAt);
  return formatDate(sermon.publishedAt);
}

interface SermonTableProps {
  sermons: AdminSermon[];
  loading: boolean;
  categories: AdminCategory[];
  speakers: AdminSpeaker[];
  selected: Set<string>;
  allSelected: boolean;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
  onDeleted?: (id: string) => void;
}

const checkbox = "size-5 cursor-pointer rounded-md border-gray-300 text-brand-500 focus:ring-2 focus:ring-brand-100 focus:ring-offset-0";

export default function SermonTable({ sermons, loading, categories, speakers, selected, allSelected, onToggle, onToggleAll, onDeleted }: SermonTableProps) {
  if (loading) return <RowSkeletons rows={7} />;
  if (sermons.length === 0) return <EmptyState title="No sermons match">Try another tab, or clear the search and filters.</EmptyState>;

  const speakerName = (id: string | null) => speakers.find((s) => s.id === id)?.name ?? "—";
  const categoryName = (ids: string[]) => categories.find((c) => c.id === ids[0])?.name;

  return (
    // Scrolls sideways on narrow screens rather than squashing the columns.
    <div className="overflow-x-auto">
      <table className="w-full min-w-[60rem] border-collapse text-left">
        <thead>
          <tr className="border-b border-border text-xs font-medium uppercase tracking-[0.08em] text-muted">
            <th scope="col" className="w-12 py-3.5 pl-6 pr-2">
              <input type="checkbox" className={checkbox} checked={allSelected} onChange={onToggleAll} aria-label="Select every sermon on this page" />
            </th>
            <th scope="col" className="px-3 py-3.5 font-medium">Sermon</th>
            <th scope="col" className="px-3 py-3.5 font-medium">Speaker</th>
            <th scope="col" className="px-3 py-3.5 font-medium">Category</th>
            <th scope="col" className="px-3 py-3.5 font-medium">Length</th>
            <th scope="col" className="px-3 py-3.5 font-medium">Status</th>
            <th scope="col" className="px-3 py-3.5 font-medium">Date</th>
            <th scope="col" className="w-16 py-3.5 pl-3 pr-4">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {sermons.map((sermon) => {
            const isSelected = selected.has(sermon.id);
            const missing = missingLabels(sermon);
            const category = categoryName(sermon.categoryIds);
            return (
              <tr key={sermon.id} className={cn("border-b border-border last:border-b-0", isSelected ? "bg-brand-25" : "hover:bg-gray-25")}>
                <td className="py-3 pl-6 pr-2">
                  <input type="checkbox" className={checkbox} checked={isSelected} onChange={() => onToggle(sermon.id)} aria-label={`Select ${sermon.title}`} />
                </td>
                <td className="px-3 py-3">
                  <div className="flex items-center gap-3.5">
                    <Thumb id={sermon.id} src={sermon.thumbnailUrl} />
                    <div className="min-w-0">
                      <Link href={ADMIN_ROUTES.sermon(sermon.id)} className="block max-w-[22rem] truncate font-semibold text-foreground hover:underline">
                        {sermon.title}
                      </Link>
                      {missing.length > 0 && <p className="text-sm text-error-600">{missing.join(" · ")}</p>}
                    </div>
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-[0.9375rem] text-foreground">{speakerName(sermon.speakerId)}</td>
                <td className="px-3 py-3 text-[0.9375rem] text-foreground">
                  {category ?? (
                    <span className="text-error-600">
                      <span aria-hidden>—</span>
                      <span className="sr-only">None</span>
                    </span>
                  )}
                  {sermon.categoryIds.length > 1 && <span className="text-sm text-muted"> +{sermon.categoryIds.length - 1}</span>}
                </td>
                <td className="px-3 py-3 text-sm whitespace-nowrap text-muted">{formatMinutes(sermon.durationSeconds)}</td>
                <td className="px-3 py-3">
                  <SermonStatusBadge status={sermon.status} />
                </td>
                <td className="px-3 py-3 text-sm whitespace-nowrap text-muted">{dateOf(sermon)}</td>
                <td className="py-3 pl-3 pr-4 text-right">
                  <SermonRowMenu sermon={sermon} onDeleted={onDeleted} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
