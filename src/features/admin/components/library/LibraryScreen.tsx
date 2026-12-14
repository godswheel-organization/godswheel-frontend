"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils/cn";
import {
  useGetAdminCategoriesQuery,
  useGetAdminSpeakersQuery,
  useGetOverviewQuery,
  useMergeSpeakersMutation,
  useReorderCategoriesMutation,
} from "../../api/adminApi";
import { ADMIN_FEATURES } from "../../lib/features";
import { initials, plural } from "../../lib/format";
import { ADMIN_ROUTES } from "../../lib/routes";
import type { AdminCategory, AdminSpeaker } from "../../types";
import { Card, CardHeader } from "../ui/Card";
import Dialog from "../ui/Dialog";
import { Field, Select } from "../ui/fields";
import PageHeader from "../ui/PageHeader";
import Pagination from "../ui/Pagination";
import { adminErrorMessage, ErrorPanel, FormError, RowSkeletons } from "../ui/states";
import { iconButton, primaryButton, secondaryButton, smallButton } from "../ui/styles";
import CategoryDialog from "./CategoryDialog";
import SpeakerDialog from "./SpeakerDialog";

// How sermons are grouped (the app's chips, in this order) and who preached them.
export default function LibraryScreen() {
  return (
    <>
      <PageHeader
        title="Categories & Speakers"
        subtitle={
          ADMIN_FEATURES.categoryOrder
            ? "How sermons are grouped and who preached them. The order here is the order of the chips in the app."
            : "How sermons are grouped and who preached them."
        }
      />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <CategoriesCard />
        <SpeakersCard />
      </div>
    </>
  );
}

// Rows per page in each card.
const PAGE_SIZE = 10;

// One page of an already-loaded list (both lists come whole, since the pickers and the merge need all of them). If
// the list shrinks under the current page, it falls back to the last page there is.
//
// follow(id) keeps the page on one item, for one just added or renamed: it goes on the end of the list at first, then
// moves to its place in the API's order when the list reloads, possibly onto another page. Its row is briefly
// highlighted and scrolled into view. Choosing a page by hand stops the following.
function usePage<T extends { id: string }>(items: T[] | undefined) {
  const [wanted, setWanted] = useState(1);
  const [followId, setFollowId] = useState<string | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);

  const total = items?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const followed = followId && items ? items.findIndex((item) => item.id === followId) : -1;
  const page = followed >= 0 ? Math.floor(followed / PAGE_SIZE) + 1 : Math.min(wanted, totalPages);
  // Remember the followed item's page, so if it's then deleted the card stays there instead of jumping back.
  if (followed >= 0 && wanted !== page) setWanted(page);
  const offset = (page - 1) * PAGE_SIZE;
  const rows = items?.slice(offset, offset + PAGE_SIZE) ?? [];

  // The highlight fades after a moment.
  useEffect(() => {
    if (!flashId) return;
    const timer = setTimeout(() => setFlashId(null), 2500);
    return () => clearTimeout(timer);
  }, [flashId]);

  // Bring the highlighted row on screen once it's on this page (the list may still be reloading when it's saved).
  const flashShown = flashId !== null && rows.some((row) => row.id === flashId);
  useEffect(() => {
    if (flashShown) document.querySelector(`[data-row="${flashId}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [flashShown, flashId]);

  return {
    page,
    offset,
    total,
    totalPages,
    rows,
    setPage: (next: number) => {
      setFollowId(null);
      setWanted(next);
    },
    follow: (id: string) => {
      setFollowId(id);
      setFlashId(id);
    },
    flashing: (id: string) => id === flashId,
  };
}

// The footer, only when there's more than one page.
function PageFooter({ paging }: { paging: Pick<ReturnType<typeof usePage>, "page" | "total" | "totalPages" | "setPage"> }) {
  if (paging.totalPages <= 1) return null;
  return <Pagination page={paging.page} pageSize={PAGE_SIZE} total={paging.total} totalPages={paging.totalPages} onPage={paging.setPage} />;
}

// ---- Categories ----

function CategoriesCard() {
  const { data: categories, isLoading, error, refetch } = useGetAdminCategoriesQuery();
  const { data: overview } = useGetOverviewQuery();
  const [reorder] = useReorderCategoriesMutation();
  const [editing, setEditing] = useState<AdminCategory | "new" | null>(null);
  const paging = usePage(categories);

  // index is in the whole list. Moving past the top or bottom of the page follows the category onto the next one.
  const move = (index: number, step: -1 | 1) => {
    if (!categories) return;
    const ids = categories.map((c) => c.id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    paging.setPage(Math.floor((index + step) / PAGE_SIZE) + 1);
    reorder(ids)
      .unwrap()
      .catch((failure) => toast.error(adminErrorMessage(failure, "Couldn't save the new order.")));
  };

  const uncategorised = overview?.attention.noCategory.count ?? 0;

  return (
    <Card aria-labelledby="cat-title">
      <CardHeader
        title="Categories"
        titleId="cat-title"
        subtitle={
          categories && (
            <>
              {plural(categories.length, "category", "categories")}
              {uncategorised > 0 && (
                <>
                  {" · "}
                  <Link href={ADMIN_ROUTES.sermonsWith({ status: "missing", missing: "category" })} className="text-error-600 underline underline-offset-4">
                    {plural(uncategorised, "sermon")} {uncategorised === 1 ? "has" : "have"} none
                  </Link>
                </>
              )}
            </>
          )
        }
        aside={
          <button type="button" className={smallButton} onClick={() => setEditing("new")}>
            <Plus className="size-4" aria-hidden />
            New category
          </button>
        }
      />
      {error ? (
        <ErrorPanel error={error} onRetry={() => void refetch()} className="m-5" />
      ) : isLoading || !categories ? (
        <RowSkeletons rows={6} />
      ) : (
        <ol start={paging.offset + 1}>
          {paging.rows.map((category, row) => {
            const index = paging.offset + row;
            return (
              <li
                key={category.id}
                data-row={category.id}
                className={cn(
                  "flex items-center gap-3 border-b border-border px-4 py-3 transition-colors duration-700 last:border-b-0 sm:px-6",
                  paging.flashing(category.id) && "bg-brand-500/10"
                )}
              >
                {ADMIN_FEATURES.categoryOrder && (
                <div className="flex flex-col">
                  <button type="button" className={cn(iconButton, "size-7")} disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Move ${category.name} up`}>
                    <ArrowUp className="size-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    className={cn(iconButton, "size-7")}
                    disabled={index === categories.length - 1}
                    onClick={() => move(index, 1)}
                    aria-label={`Move ${category.name} down`}
                  >
                    <ArrowDown className="size-4" aria-hidden />
                  </button>
                </div>
                )}
                {ADMIN_FEATURES.categoryOrder && <span className="w-6 text-sm tabular-nums text-muted">{index + 1}</span>}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-foreground">{category.name}</p>
                  <p className="text-sm text-muted">{plural(category.sermonCount, "sermon")}</p>
                </div>
                <button type="button" className="text-sm font-medium text-foreground underline underline-offset-4 hover:text-brand-500" onClick={() => setEditing(category)}>
                  Edit<span className="sr-only"> {category.name}</span>
                </button>
              </li>
            );
          })}
        </ol>
      )}
      {categories && <PageFooter paging={paging} />}
      {editing && categories && (
        <CategoryDialog
          key={editing === "new" ? "new" : editing.id}
          category={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => paging.follow(saved.id)}
        />
      )}
    </Card>
  );
}

// ---- Speakers ----

function SpeakersCard() {
  const { data: speakers, isLoading, error, refetch } = useGetAdminSpeakersQuery();
  const [editing, setEditing] = useState<AdminSpeaker | "new" | null>(null);
  const [merging, setMerging] = useState(false);
  const paging = usePage(speakers);

  return (
    <Card aria-labelledby="spk-title">
      <CardHeader
        title="Speakers"
        titleId="spk-title"
        subtitle={speakers && plural(speakers.length, "speaker")}
        aside={
          <div className="flex gap-2">
            {ADMIN_FEATURES.speakerMerge && (
              <button type="button" className={smallButton} disabled={!speakers || speakers.length < 2} onClick={() => setMerging(true)}>
                Merge
              </button>
            )}
            <button type="button" className={smallButton} onClick={() => setEditing("new")}>
              <Plus className="size-4" aria-hidden />
              Add
            </button>
          </div>
        }
      />
      {error ? (
        <ErrorPanel error={error} onRetry={() => void refetch()} className="m-5" />
      ) : isLoading || !speakers ? (
        <RowSkeletons rows={3} />
      ) : (
        <ul>
          {paging.rows.map((speaker) => (
            <li
              key={speaker.id}
              data-row={speaker.id}
              className={cn(
                "flex items-center gap-3.5 border-b border-border px-4 py-3.5 transition-colors duration-700 last:border-b-0 sm:px-6",
                paging.flashing(speaker.id) && "bg-brand-500/10"
              )}
            >
              {speaker.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- a data URL or the API's storage
                <img src={speaker.imageUrl} alt="" className="size-11 shrink-0 rounded-full object-cover" />
              ) : (
                <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gray-100 text-sm font-semibold text-gray-600">
                  {initials(speaker.name)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-foreground">{speaker.name}</p>
                <p className="text-sm text-muted">
                  {plural(speaker.sermonCount, "sermon")}
                  {!speaker.imageUrl && " · no photo"}
                </p>
              </div>
              <button type="button" className="text-sm font-medium text-foreground underline underline-offset-4 hover:text-brand-500" onClick={() => setEditing(speaker)}>
                Edit<span className="sr-only"> {speaker.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {speakers && <PageFooter paging={paging} />}
      {editing && (
        <SpeakerDialog
          key={editing === "new" ? "new" : editing.id}
          speaker={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => paging.follow(saved.id)}
        />
      )}
      {merging && speakers && <MergeDialog speakers={speakers} onClose={() => setMerging(false)} />}
    </Card>
  );
}

function MergeDialog({ speakers, onClose }: { speakers: AdminSpeaker[]; onClose: () => void }) {
  const [fromId, setFromId] = useState(speakers.at(-1)?.id ?? "");
  const [intoId, setIntoId] = useState(speakers[0]?.id ?? "");
  const [formError, setFormError] = useState<string | null>(null);
  const [merge, { isLoading }] = useMergeSpeakersMutation();
  const from = speakers.find((s) => s.id === fromId);
  const into = speakers.find((s) => s.id === intoId);

  const run = async () => {
    setFormError(null);
    try {
      await merge({ fromId, intoId }).unwrap();
      toast.success(`Merged ${from?.name} into ${into?.name}`);
      onClose();
    } catch (failure) {
      setFormError(adminErrorMessage(failure));
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Merge speakers"
      description="For one person entered twice. The duplicate's sermons move to the speaker you keep, then the duplicate is removed."
      footer={
        <>
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={primaryButton} disabled={isLoading || !from || !into || fromId === intoId} onClick={() => void run()}>
            {isLoading ? "Merging…" : "Merge"}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-5 pb-2">
        {formError && <FormError>{formError}</FormError>}
        <Field id="merge-from" label="Duplicate to remove">
          <Select id="merge-from" value={fromId} onChange={(event) => setFromId(event.target.value)}>
            {speakers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({plural(s.sermonCount, "sermon")})
              </option>
            ))}
          </Select>
        </Field>
        <Field id="merge-into" label="Speaker to keep">
          <Select id="merge-into" value={intoId} onChange={(event) => setIntoId(event.target.value)}>
            {speakers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({plural(s.sermonCount, "sermon")})
              </option>
            ))}
          </Select>
        </Field>
        {fromId === intoId ? (
          <p className="text-sm text-error-600">Choose two different speakers.</p>
        ) : (
          from &&
          into && (
            <p className="text-sm text-muted">
              {plural(from.sermonCount, "sermon")} will move from {from.name} to {into.name}.
            </p>
          )
        )}
      </div>
    </Dialog>
  );
}
