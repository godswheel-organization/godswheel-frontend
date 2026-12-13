"use client";

import { useEffect, useId, useState, type DragEvent } from "react";
import Link from "next/link";
import { CheckCircle2, CircleAlert, FileAudio, LoaderCircle, Minimize2, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { useDebouncedValue } from "@/shared/hooks/useDebouncedValue";
import { useGetAdminCategoriesQuery, useGetAdminSermonsQuery, useGetAdminSpeakersQuery } from "../../api/adminApi";
import { AUDIO_ACCEPT } from "../../lib/files";
import { formatClock, plural } from "../../lib/format";
import { LANGUAGES } from "../../lib/languages";
import { ADMIN_ROUTES } from "../../lib/routes";
import CategoryPicker from "../sermon-editor/CategoryPicker";
import ScripturePicker from "../sermon-editor/ScripturePicker";
import SpeakerPicker from "../sermon-editor/SpeakerPicker";
import Dialog from "../ui/Dialog";
import { describedBy, Field, Input, Select, TextArea } from "../ui/fields";
import { iconButton, primaryButton, secondaryButton } from "../ui/styles";
import type { AdminCategory } from "../../types";
import { DESCRIPTION_MAX, isPending, TITLE_MAX, useBulkUpload, type Row, type RowChange } from "./BulkUploadProvider";

// The bulk upload's dialog: the batch itself lives in BulkUploadProvider, so it can be minimized to a corner panel
// (BulkUploadTray) while it uploads, and opened again to watch each file.
// Each recording becomes a draft: the speaker, language and source are chosen once for the whole batch; each file gets
// its own title (from its file name, editable), description, categories and passages. Artwork comes afterwards.
export default function BulkUploadDialog() {
  const { view, rows, shared, sharedErrors, running, finished, minimize, discard, addFiles, changeRow, removeRow, changeShared, start } = useBulkUpload();
  const open = view === "open";
  const inputId = useId();
  const [dragging, setDragging] = useState(false);
  const { data: speakers = [], isLoading: speakersLoading } = useGetAdminSpeakersQuery(undefined, { skip: !open });
  const { data: categories = [], isLoading: categoriesLoading } = useGetAdminCategoriesQuery(undefined, { skip: !open });

  const pending = rows.filter(isPending);
  const failed = rows.filter((row) => row.state === "failed");

  // A file dropped beside the drop zone would otherwise open in the tab, leaving the admin.
  useEffect(() => {
    if (!open) return;
    const stop = (event: globalThis.DragEvent) => event.preventDefault();
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, [open]);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (!running) addFiles([...event.dataTransfer.files]);
  };

  // Closing mid-upload (the X, Escape, a click outside) minimizes instead: the batch carries on in the corner.
  const onOpenChange = (next: boolean) => {
    if (next) return;
    if (running) minimize();
    else discard();
  };

  const canEdit = !running && pending.length > 0;
  // Copies one file's categories to every file still to go, for a batch from one series.
  const applyCategoriesToAll = (categoryIds: string[]) => {
    for (const row of pending) if (row.categoryIds.join() !== categoryIds.join()) changeRow(row.id, { categoryIds });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      wide
      actions={
        rows.length > 0 && (
          <button type="button" className={iconButton} aria-label="Minimize: keep uploading in the corner" title="Minimize" onClick={minimize}>
            <Minimize2 className="size-4.5" aria-hidden />
          </button>
        )
      }
      title="Bulk upload"
      description="Each recording becomes a draft. Choose the speaker once for the whole batch, then give each file its title, description, categories and passage. Artwork comes before publishing."
      footer={
        finished ? (
          <>
            {failed.length > 0 && (
              <button type="button" className={`${secondaryButton} mr-auto`} onClick={() => void start()}>
                Retry {plural(failed.length, "file")}
              </button>
            )}
            {rows.length > failed.length && (
              <Link href={ADMIN_ROUTES.sermonsWith({ status: "draft" })} className={secondaryButton} onClick={discard}>
                Review the drafts
              </Link>
            )}
            <button type="button" className={primaryButton} onClick={discard}>
              Done
            </button>
          </>
        ) : (
          <>
            {running ? (
              <button type="button" className={secondaryButton} onClick={minimize}>
                Keep uploading in the background
              </button>
            ) : (
              <button type="button" className={secondaryButton} onClick={discard}>
                Cancel
              </button>
            )}
            <button type="button" className={primaryButton} disabled={pending.length === 0 || running} onClick={() => void start()}>
              {running ? "Uploading…" : pending.length ? `Upload ${plural(pending.length, "draft")}` : "Upload drafts"}
            </button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-5 pb-2">
        {!running && !finished && (
          <label
            htmlFor={inputId}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={(event) => {
              // Moving over the label's own text fires dragleave too; only leaving the label counts.
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
            }}
            onDrop={onDrop}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-gray-300 px-6 text-center transition hover:border-brand-300 hover:bg-brand-25 has-focus-visible:border-brand-500",
              rows.length ? "py-5" : "py-8",
              dragging && "border-brand-500 bg-brand-25"
            )}
          >
            <FileAudio className={cn("text-brand-500", rows.length ? "size-6" : "size-8")} strokeWidth={1.5} aria-hidden />
            <span className="font-semibold text-foreground">{dragging ? "Drop to add" : rows.length ? "Add more files" : "Choose audio files, or drop them here"}</span>
            <span className="text-sm text-muted">MP3, M4A or WAV, up to 150 MB each. As many as you like.</span>
            <input
              id={inputId}
              type="file"
              multiple
              accept={AUDIO_ACCEPT}
              className="sr-only"
              onChange={(event) => {
                addFiles([...(event.target.files ?? [])]);
                event.target.value = "";
              }}
            />
          </label>
        )}

        {(pending.length > 0 || running) && (
          <fieldset disabled={!canEdit} className="flex flex-col gap-4 rounded-2xl bg-gray-50 p-4 disabled:opacity-60 sm:p-5">
            <legend className="sr-only">For every file</legend>
            <p className="text-sm font-semibold text-foreground" aria-hidden>
              For every file
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="bulk-speaker" label="Speaker" error={sharedErrors.speakerId}>
                <SpeakerPicker
                  id="bulk-speaker"
                  speakers={speakers}
                  value={shared.speakerId}
                  onChange={(speakerId) => changeShared({ speakerId })}
                  disabled={!canEdit}
                  loading={speakersLoading}
                  invalid={Boolean(sharedErrors.speakerId)}
                  describedBy={describedBy("bulk-speaker", sharedErrors.speakerId)}
                />
              </Field>
              <Field id="bulk-language" label="Language">
                <Select id="bulk-language" value={shared.language} onChange={(event) => changeShared({ language: event.target.value })}>
                  {LANGUAGES.map((language) => (
                    <option key={language}>{language}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field id="bulk-source" label="Source (optional)">
              <Input
                id="bulk-source"
                value={shared.source}
                placeholder="Where the recordings come from, e.g. a ministry or event"
                onChange={(event) => changeShared({ source: event.target.value })}
              />
            </Field>
          </fieldset>
        )}

        {rows.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold text-foreground">
              {plural(rows.length, "file")}
              {!finished && !running && (
                <span className="font-normal text-muted"> · each needs its own description, categories and passage; titles come from the file names</span>
              )}
            </p>
            <ul className="flex flex-col divide-y divide-border rounded-xl border border-border" aria-live="polite">
              {rows.map((row) => (
                <FileRow
                  key={row.id}
                  row={row}
                  editable={!running && isPending(row)}
                  categories={categories}
                  categoriesLoading={categoriesLoading}
                  onUseCategoriesForAll={
                    pending.length > 1 && row.categoryIds.length > 0 && pending.some((other) => other.categoryIds.join() !== row.categoryIds.join())
                      ? () => applyCategoriesToAll(row.categoryIds)
                      : undefined
                  }
                  onChange={(change) => changeRow(row.id, change)}
                  onRemove={() => removeRow(row.id)}
                />
              ))}
            </ul>
          </div>
        )}

        <p className="text-xs text-muted">
          You can minimize this and carry on in the admin while it uploads; keep the tab open until every file is done. Each sermon reaches the list a few seconds after
          its upload finishes.
        </p>
      </div>
    </Dialog>
  );
}

function FileRow({
  row,
  editable,
  categories,
  categoriesLoading,
  onUseCategoriesForAll,
  onChange,
  onRemove,
}: {
  row: Row;
  editable: boolean;
  categories: AdminCategory[];
  categoriesLoading: boolean;
  // Offered when the other files' categories differ from this one's.
  onUseCategoriesForAll?: () => void;
  onChange: (change: RowChange) => void;
  onRemove: () => void;
}) {
  const { problems } = row;
  const id = (part: string) => `file-${row.id}-${part}`;
  return (
    <li className="flex items-start gap-3 px-4 py-4 text-sm">
      <span className="mt-2.5 shrink-0">
        {row.state === "done" ? (
          <CheckCircle2 className="size-5 text-success-600" aria-label="Uploaded" />
        ) : row.state === "failed" ? (
          <CircleAlert className="size-5 text-error-600" aria-label="Not uploaded" />
        ) : row.state === "saving" ? (
          <LoaderCircle className="size-5 animate-spin text-brand-500" aria-label="Uploading" />
        ) : (
          <FileAudio className="size-5 text-gray-400" aria-hidden />
        )}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {editable ? (
          <Input
            id={id("title")}
            value={row.title}
            onChange={(event) => onChange({ title: event.target.value })}
            maxLength={TITLE_MAX + 20}
            invalid={Boolean(problems?.title)}
            aria-label={`Title for ${row.file.name}`}
            aria-describedby={describedBy(id("title"), problems?.title)}
            className="py-2"
          />
        ) : (
          <span className="block truncate py-2 font-medium text-foreground">{row.title}</span>
        )}
        {problems?.title && (
          <span id={`${id("title")}-error`} className="text-error-600">
            {problems.title}
          </span>
        )}
        <span className="block truncate text-muted">
          {row.file.name}
          {row.duration === undefined ? " · reading length…" : row.duration ? ` · ${formatClock(row.duration)}` : ""}
        </span>
        {problems?.duration && <span className="text-error-600">{problems.duration}</span>}
        {row.state === "saving" && <UploadProgress progress={row.progress ?? 0} label={row.title} />}
        {isPending(row) && <DuplicateHint title={row.title} />}

        {editable && (
          <div className="mt-3 flex flex-col gap-4">
            <Field id={id("description")} label="Description" aside={`${row.description.length} / ${DESCRIPTION_MAX}`} error={problems?.description}>
              <TextArea
                id={id("description")}
                rows={3}
                maxLength={DESCRIPTION_MAX}
                value={row.description}
                placeholder="What is this sermon about? Two or three sentences listeners will read before pressing play."
                onChange={(event) => onChange({ description: event.target.value })}
                invalid={Boolean(problems?.description)}
                aria-describedby={describedBy(id("description"), problems?.description)}
              />
            </Field>
            <div className="flex flex-col gap-1.5">
              <CategoryPicker
                id={id("categories")}
                value={row.categoryIds}
                categories={categories}
                loading={categoriesLoading}
                error={problems?.categoryIds}
                onChange={(categoryIds) => onChange({ categoryIds })}
              />
              {onUseCategoriesForAll && (
                <button
                  type="button"
                  className="self-start text-sm font-medium text-brand-600 underline-offset-4 hover:underline"
                  onClick={onUseCategoriesForAll}
                >
                  Use these categories for every file
                </button>
              )}
            </div>
            <ScripturePicker idPrefix={id("scripture")} compact value={row.scriptures} error={problems?.scriptures} onChange={(scriptures) => onChange({ scriptures })} />
          </div>
        )}
        {row.error && <span className="mt-1 text-error-600">{row.error}</span>}
      </div>
      {editable && (
        <button type="button" className="mt-2.5 text-sm font-medium text-muted underline underline-offset-4 hover:text-foreground" onClick={onRemove}>
          Remove<span className="sr-only"> {row.file.name}</span>
        </button>
      )}
    </li>
  );
}

const normalise = (title: string) => title.trim().toLowerCase().replace(/\s+/g, " ");

// Warns when a sermon of the same title is already in the catalogue: often the same recording uploaded twice.
function DuplicateHint({ title }: { title: string }) {
  const query = useDebouncedValue(title.trim(), 400);
  const { data } = useGetAdminSermonsQuery({ status: "all", q: query }, { skip: query.length < 3 });
  const match = data?.items.find((sermon) => normalise(sermon.title) === normalise(query));
  if (!match) return null;
  return (
    <span className="flex items-start gap-1.5 text-warning-700">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        &ldquo;{match.title}&rdquo; is already in the catalogue ({match.status}). Remove this file if it&rsquo;s the same recording.
      </span>
    </span>
  );
}

// How much of a recording has gone up. Once it has all gone, the server still has to accept it.
export function UploadProgress({ progress, label, className }: { progress: number; label: string; className?: string }) {
  const percent = Math.round(progress * 100);
  return (
    <span className={cn("mt-1 flex items-center gap-2.5", className)}>
      <span
        role="progressbar"
        aria-label={`Uploading ${label}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100"
      >
        <span className="block h-full rounded-full bg-brand-500 transition-[width] duration-300 ease-out" style={{ width: `${percent}%` }} />
      </span>
      <span className="w-20 shrink-0 text-right text-xs tabular-nums text-muted">{percent < 100 ? `${percent}%` : "Finishing…"}</span>
    </span>
  );
}
