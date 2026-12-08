"use client";

import { useEffect, useId, useState, type DragEvent } from "react";
import Link from "next/link";
import { CheckCircle2, CircleAlert, FileAudio, LoaderCircle, TriangleAlert } from "lucide-react";
import toast from "react-hot-toast";
import { cn } from "@/lib/utils/cn";
import { useDebouncedValue } from "@/shared/hooks/useDebouncedValue";
import { useCreateSermonMutation, useGetAdminCategoriesQuery, useGetAdminSermonsQuery, useGetAdminSpeakersQuery } from "../../api/adminApi";
import { AUDIO_ACCEPT, readAudioDuration, titleFromFileName } from "../../lib/files";
import { formatClock, plural } from "../../lib/format";
import { LANGUAGES } from "../../lib/languages";
import { ADMIN_ROUTES } from "../../lib/routes";
import type { AdminScripture } from "../../types";
import CategoryPicker from "../sermon-editor/CategoryPicker";
import ScripturePicker from "../sermon-editor/ScripturePicker";
import SpeakerPicker from "../sermon-editor/SpeakerPicker";
import Dialog from "../ui/Dialog";
import { describedBy, Field, Input, Select, TextArea } from "../ui/fields";
import { adminErrorMessage } from "../ui/states";
import { primaryButton, secondaryButton } from "../ui/styles";

const TITLE_MAX = 160;
const DESCRIPTION_MAX = 600;

interface Row {
  id: string;
  file: File;
  title: string;
  // undefined while it's being read from the file.
  duration?: number | null;
  // Each sermon's own: no two recordings share a description or passage.
  description: string;
  scriptures: AdminScripture[];
  state: "waiting" | "saving" | "done" | "failed";
  // What's missing or wrong, found before anything is created.
  problems?: RowProblems;
  // Why the API turned it down.
  error?: string;
}

type RowProblems = Partial<Record<"title" | "description" | "scriptures", string>>;

// What every file in the batch gets: a batch is usually one speaker or one series.
interface Shared {
  speakerId: string | null;
  categoryIds: string[];
  language: string;
  source: string;
}

type SharedProblems = Partial<Record<"speakerId" | "categoryIds", string>>;

const NO_SHARED: Shared = { speakerId: null, categoryIds: [], language: "English", source: "" };

// Everything but the source is required, as in the single upload.
function rowProblems(row: Row): RowProblems | undefined {
  const problems: RowProblems = {};
  const title = row.title.trim();
  if (!title) problems.title = "Give it a title.";
  else if (title.length > TITLE_MAX) problems.title = `Keep the title under ${TITLE_MAX} characters.`;
  if (!row.description.trim()) problems.description = "Write a description.";
  if (row.scriptures.length === 0) problems.scriptures = "Add at least one passage.";
  return Object.keys(problems).length ? problems : undefined;
}

function sharedProblems(shared: Shared): SharedProblems {
  const problems: SharedProblems = {};
  if (!shared.speakerId) problems.speakerId = "Choose the speaker.";
  if (shared.categoryIds.length === 0) problems.categoryIds = "Choose at least one category.";
  return problems;
}

const isAudio = (file: File) => file.type.startsWith("audio/") || /\.(mp3|m4a|aac|wav|ogg)$/i.test(file.name);
const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
const isPending = (row: Row) => row.state === "waiting" || row.state === "failed";

// Several recordings at once. Each becomes a draft: the speaker, categories, language and source are chosen once for
// the whole batch; each file gets its own title (from its file name, editable), description and passages. Artwork
// comes afterwards.
export default function BulkUploadDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const inputId = useId();
  const [rows, setRows] = useState<Row[]>([]);
  const [shared, setShared] = useState<Shared>(NO_SHARED);
  const [sharedErrors, setSharedErrors] = useState<SharedProblems>({});
  const [running, setRunning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const { data: speakers = [], isLoading: speakersLoading } = useGetAdminSpeakersQuery();
  const { data: categories = [], isLoading: categoriesLoading } = useGetAdminCategoriesQuery();
  const [createSermon] = useCreateSermonMutation();

  const pending = rows.filter(isPending);
  const failed = rows.filter((row) => row.state === "failed");
  const finished = rows.length > 0 && !running && rows.every((row) => row.state === "done" || row.state === "failed");

  // Closing or reloading the tab mid-batch would lose the rest of it.
  useEffect(() => {
    if (!running) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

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

  const update = (id: string, change: Partial<Row>) => setRows((current) => current.map((row) => (row.id === id ? { ...row, ...change } : row)));

  const addFiles = (files: File[]) => {
    const audio = files.filter(isAudio);
    const fresh = audio.filter((file, index) => !rows.some((row) => sameFile(row.file, file)) && audio.findIndex((other) => sameFile(other, file)) === index);
    const notAudio = files.length - audio.length;
    const repeated = audio.length - fresh.length;
    if (notAudio) toast.error(`Skipped ${plural(notAudio, "file")} that ${notAudio === 1 ? "isn't" : "aren't"} audio`);
    if (repeated) toast(`Skipped ${plural(repeated, "file")} already in the list`);
    if (fresh.length === 0) return;

    const added: Row[] = fresh.map((file) => ({ id: crypto.randomUUID(), file, title: titleFromFileName(file.name), description: "", scriptures: [], state: "waiting" }));
    setRows((current) => [...current, ...added]);
    // Lengths are read straight away, so they show before anything is created.
    for (const row of added) void readAudioDuration(row.file).then((duration) => update(row.id, { duration }));
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (!running) addFiles([...event.dataTransfer.files]);
  };

  const start = async () => {
    const todo = rows.filter(isPending);
    // Everything is checked first, so a batch doesn't stop halfway on one file.
    const forAll = sharedProblems(shared);
    setSharedErrors(forAll);
    let invalid = Object.keys(forAll).length > 0;
    for (const row of todo) {
      const problems = rowProblems(row);
      if (problems) invalid = true;
      update(row.id, { problems });
    }
    if (invalid) {
      toast.error("Some fields need another look.");
      return;
    }

    setRunning(true);
    let made = 0;
    let missed = 0;
    for (const row of todo) {
      update(row.id, { state: "saving", error: undefined });
      const duration = row.duration === undefined ? await readAudioDuration(row.file) : row.duration;
      try {
        await createSermon({
          title: row.title.trim(),
          speakerId: shared.speakerId,
          categoryIds: shared.categoryIds,
          durationSeconds: duration,
          thumbnailUrl: null,
          description: row.description.trim(),
          language: shared.language,
          source: shared.source.trim(),
          scriptures: row.scriptures,
          audioFileName: row.file.name,
          hasAudio: true,
          status: "draft",
          publishedAt: null,
        }).unwrap();
        made++;
        update(row.id, { state: "done", duration });
      } catch (error) {
        missed++;
        update(row.id, { state: "failed", duration, error: adminErrorMessage(error) });
      }
    }
    setRunning(false);
    if (made) toast.success(`${plural(made, "draft")} created`);
    if (missed) toast.error(`${plural(missed, "file")} couldn't be added. Retry ${missed === 1 ? "it" : "them"} from the list.`);
  };

  const close = (next: boolean) => {
    if (running) return;
    onOpenChange(next);
    if (!next) {
      setRows([]);
      setShared(NO_SHARED);
      setSharedErrors({});
    }
  };

  const canEdit = !running && pending.length > 0;
  const changeShared = (change: Partial<Shared>) => {
    setShared((current) => ({ ...current, ...change }));
    // A fixed field's error goes once it's filled in.
    setSharedErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in change))));
  };

  return (
    <Dialog
      open={open}
      onOpenChange={close}
      wide
      title="Bulk upload"
      description="Each recording becomes a draft. Choose the speaker and categories once for the whole batch, then give each file its title, description and passage. Artwork comes before publishing."
      footer={
        finished ? (
          <>
            {failed.length > 0 && (
              <button type="button" className={`${secondaryButton} mr-auto`} onClick={() => void start()}>
                Retry {plural(failed.length, "file")}
              </button>
            )}
            {rows.length > failed.length && (
              <Link href={ADMIN_ROUTES.sermonsWith({ status: "draft" })} className={secondaryButton} onClick={() => close(false)}>
                Review the drafts
              </Link>
            )}
            <button type="button" className={primaryButton} onClick={() => close(false)}>
              Done
            </button>
          </>
        ) : (
          <>
            <button type="button" className={secondaryButton} disabled={running} onClick={() => close(false)}>
              Cancel
            </button>
            <button type="button" className={primaryButton} disabled={pending.length === 0 || running} onClick={() => void start()}>
              {running ? "Creating drafts…" : pending.length ? `Create ${plural(pending.length, "draft")}` : "Create drafts"}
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
            <span className="text-sm text-muted">MP3, M4A, AAC, WAV or OGG. As many as you like.</span>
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
            <CategoryPicker
              value={shared.categoryIds}
              categories={categories}
              loading={categoriesLoading}
              error={sharedErrors.categoryIds}
              onChange={(categoryIds) => changeShared({ categoryIds })}
            />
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
              {!finished && !running && <span className="font-normal text-muted"> · each needs its own description and passage; titles come from the file names</span>}
            </p>
            <ul className="flex flex-col divide-y divide-border rounded-xl border border-border" aria-live="polite">
              {rows.map((row) => (
                <FileRow
                  key={row.id}
                  row={row}
                  editable={!running && isPending(row)}
                  onChange={(change) => {
                    const fixed = Object.keys(change);
                    const problems = Object.fromEntries(Object.entries(row.problems ?? {}).filter(([key]) => !fixed.includes(key)));
                    update(row.id, { ...change, problems: Object.keys(problems).length ? problems : undefined, error: undefined });
                  }}
                  onRemove={() => setRows((current) => current.filter((other) => other.id !== row.id))}
                />
              ))}
            </ul>
          </div>
        )}

        <p className="text-xs text-muted">
          While the API has no upload endpoint, only each file&rsquo;s name and length are saved; the recording stays on this computer.
        </p>
      </div>
    </Dialog>
  );
}

function FileRow({ row, editable, onChange, onRemove }: { row: Row; editable: boolean; onChange: (change: Partial<Pick<Row, "title" | "description" | "scriptures">>) => void; onRemove: () => void }) {
  const { problems } = row;
  const id = (part: string) => `file-${row.id}-${part}`;
  return (
    <li className="flex items-start gap-3 px-4 py-4 text-sm">
      <span className="mt-2.5 shrink-0">
        {row.state === "done" ? (
          <CheckCircle2 className="size-5 text-success-600" aria-label="Created" />
        ) : row.state === "failed" ? (
          <CircleAlert className="size-5 text-error-600" aria-label="Not created" />
        ) : row.state === "saving" ? (
          <LoaderCircle className="size-5 animate-spin text-brand-500" aria-label="Creating" />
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
