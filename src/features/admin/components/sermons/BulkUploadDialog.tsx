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
import CategoryPicker from "../sermon-editor/CategoryPicker";
import Dialog from "../ui/Dialog";
import { Field, Input, Select } from "../ui/fields";
import { adminErrorMessage } from "../ui/states";
import { primaryButton, secondaryButton } from "../ui/styles";

const TITLE_MAX = 160;

interface Row {
  id: string;
  file: File;
  title: string;
  // undefined while it's being read from the file.
  duration?: number | null;
  state: "waiting" | "saving" | "done" | "failed";
  error?: string;
}

// What every file in the batch gets: a batch is usually one speaker or one series.
interface Shared {
  speakerId: string | null;
  categoryIds: string[];
  language: string;
}

const NO_SHARED: Shared = { speakerId: null, categoryIds: [], language: "English" };

const isAudio = (file: File) => file.type.startsWith("audio/") || /\.(mp3|m4a|aac|wav|ogg)$/i.test(file.name);
const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
const isPending = (row: Row) => row.state === "waiting" || row.state === "failed";

// Several recordings at once. Each becomes a draft: titled from its file name (editable here), with the speaker,
// categories and language chosen once for the whole batch. Descriptions, passages and artwork come afterwards.
export default function BulkUploadDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const inputId = useId();
  const [rows, setRows] = useState<Row[]>([]);
  const [shared, setShared] = useState<Shared>(NO_SHARED);
  const [running, setRunning] = useState(false);
  const [dragging, setDragging] = useState(false);
  const { data: speakers = [] } = useGetAdminSpeakersQuery();
  const { data: categories = [] } = useGetAdminCategoriesQuery();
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

    const added: Row[] = fresh.map((file) => ({ id: crypto.randomUUID(), file, title: titleFromFileName(file.name), state: "waiting" }));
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
    // Titles are checked first, so a batch doesn't stop halfway on one.
    let invalid = false;
    for (const row of todo) {
      const title = row.title.trim();
      const error = !title ? "Give it a title." : title.length > TITLE_MAX ? `Keep the title under ${TITLE_MAX} characters.` : undefined;
      if (error) invalid = true;
      update(row.id, { error, state: error ? "failed" : row.state });
    }
    if (invalid) return;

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
          description: "",
          language: shared.language,
          source: "",
          scriptures: [],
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
    }
  };

  const canEdit = !running && pending.length > 0;

  return (
    <Dialog
      open={open}
      onOpenChange={close}
      wide
      title="Bulk upload"
      description="Each recording becomes a draft. Choose the speaker and categories once for the whole batch, check the titles, then add descriptions and artwork before publishing."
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
              <Field id="bulk-speaker" label="Speaker">
                <Select id="bulk-speaker" value={shared.speakerId ?? ""} onChange={(event) => setShared({ ...shared, speakerId: event.target.value || null })}>
                  <option value="">Choose later</option>
                  {speakers.map((speaker) => (
                    <option key={speaker.id} value={speaker.id}>
                      {speaker.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field id="bulk-language" label="Language">
                <Select id="bulk-language" value={shared.language} onChange={(event) => setShared({ ...shared, language: event.target.value })}>
                  {LANGUAGES.map((language) => (
                    <option key={language}>{language}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <CategoryPicker value={shared.categoryIds} categories={categories} onChange={(categoryIds) => setShared({ ...shared, categoryIds })} />
          </fieldset>
        )}

        {rows.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold text-foreground">
              {plural(rows.length, "file")}
              {!finished && !running && <span className="font-normal text-muted"> · titles come from the file names; change any that read oddly</span>}
            </p>
            <ul className="flex flex-col divide-y divide-border rounded-xl border border-border" aria-live="polite">
              {rows.map((row) => (
                <FileRow
                  key={row.id}
                  row={row}
                  editable={!running && isPending(row)}
                  onTitle={(title) => update(row.id, { title, error: undefined })}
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

function FileRow({ row, editable, onTitle, onRemove }: { row: Row; editable: boolean; onTitle: (title: string) => void; onRemove: () => void }) {
  return (
    <li className="flex items-start gap-3 px-4 py-3 text-sm">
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
            value={row.title}
            onChange={(event) => onTitle(event.target.value)}
            maxLength={TITLE_MAX + 20}
            invalid={Boolean(row.error)}
            aria-label={`Title for ${row.file.name}`}
            className="py-2"
          />
        ) : (
          <span className="block truncate py-2 font-medium text-foreground">{row.title}</span>
        )}
        <span className="block truncate text-muted">
          {row.file.name}
          {row.duration === undefined ? " · reading length…" : row.duration ? ` · ${formatClock(row.duration)}` : ""}
        </span>
        {row.error && <span className="text-error-600">{row.error}</span>}
        {isPending(row) && <DuplicateHint title={row.title} />}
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
