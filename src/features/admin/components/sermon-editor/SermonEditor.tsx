"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import toast from "react-hot-toast";
import { toApiError } from "@/lib/api/apiError";
import Loader from "@/shared/ui/loaders/Loader";
import {
  useCreateSermonMutation,
  useGetAdminCategoriesQuery,
  useGetAdminSermonQuery,
  useGetAdminSpeakersQuery,
  useUpdateSermonMutation,
} from "../../api/adminApi";
import { audioProblem, blobFromDataUrl, UNKNOWN_LENGTH } from "../../lib/files";
import { formatDate, formatDateTime } from "../../lib/format";
import { LANGUAGES } from "../../lib/languages";
import { ADMIN_ROUTES } from "../../lib/routes";
import type { AdminSermon, AdminSermonInput, SermonStatus } from "../../types";
import { Card } from "../ui/Card";
import { describedBy, Field, Input, Select, TextArea } from "../ui/fields";
import SermonStatusBadge from "../ui/StatusFor";
import { adminErrorMessage, ErrorPanel, FormError } from "../ui/states";
import { dangerButton, primaryButton, secondaryButton } from "../ui/styles";
import DeleteSermonDialog from "../sermons/DeleteSermonDialog";
import AudioCard from "./AudioCard";
import CategoryPicker from "./CategoryPicker";
import ScripturePicker from "./ScripturePicker";
import SpeakerPicker from "./SpeakerPicker";
import ThumbnailCard from "./ThumbnailCard";

const TITLE_MAX = 160;
const DESCRIPTION_MAX = 600;

const EMPTY: AdminSermonInput = {
  title: "",
  speakerId: null,
  categoryIds: [],
  durationSeconds: null,
  thumbnailUrl: null,
  description: "",
  language: "English",
  source: "",
  scriptures: [],
  audioFileName: null,
  hasAudio: false,
  status: "draft",
  publishedAt: null,
};

const inputOf = (sermon: AdminSermon): AdminSermonInput => ({
  title: sermon.title,
  speakerId: sermon.speakerId,
  categoryIds: sermon.categoryIds,
  durationSeconds: sermon.durationSeconds,
  thumbnailUrl: sermon.thumbnailUrl,
  description: sermon.description,
  language: sermon.language,
  source: sermon.source,
  scriptures: sermon.scriptures,
  audioFileName: sermon.audioFileName,
  hasAudio: sermon.hasAudio,
  status: sermon.status,
  publishedAt: sermon.publishedAt,
});

// A <input type="datetime-local"> value (local time, minutes) from an ISO time, and back.
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};
const fromLocalInput = (value: string) => (value ? new Date(value).toISOString() : null);

// The API's names for fields in its validation errors, as the form's ("sermon.speaker" → speakerId).
const API_FIELDS: Record<string, string> = {
  speaker: "speakerId",
  speaker_id: "speakerId",
  categories: "categoryIds",
  category_ids: "categoryIds",
  published_at: "publishedAt",
  scheduled_date: "publishedAt",
  scheduled_time: "publishedAt",
  publication: "status",
};
const formField = (apiField: string) => {
  const name = apiField.replace(/^(sermon|metadata)\./, "").split(".")[0];
  return API_FIELDS[name] ?? name;
};

// Upload a new sermon (no id) or edit one. The editor works on a copy; nothing changes until Save.
export default function SermonEditor({ sermonId }: { sermonId?: string }) {
  const { data: sermon, isLoading, error, refetch } = useGetAdminSermonQuery(sermonId ?? "", { skip: !sermonId });

  if (sermonId && error) return <ErrorPanel error={error} onRetry={() => void refetch()} />;
  if (sermonId && (isLoading || !sermon)) {
    return (
      <div className="flex justify-center py-24">
        <Loader label="Loading sermon" />
      </div>
    );
  }
  return <EditorForm key={sermon?.updatedAt ?? "new"} sermon={sermon} />;
}

function EditorForm({ sermon }: { sermon?: AdminSermon }) {
  const router = useRouter();
  const isNew = !sermon;
  const [values, setValues] = useState<AdminSermonInput>(sermon ? inputOf(sermon) : EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [dirty, setDirty] = useState(false);
  // The recording chosen for a new sermon; it's uploaded on Save.
  const [audioFile, setAudioFile] = useState<File | null>(null);

  // The first visit after signing in can take a few seconds (the mock copies the live catalogue), so these say when
  // they're still loading.
  const { data: speakers = [], isLoading: speakersLoading } = useGetAdminSpeakersQuery();
  const { data: categories = [], isLoading: categoriesLoading } = useGetAdminCategoriesQuery();
  const [createSermon, { isLoading: creating }] = useCreateSermonMutation();
  const [updateSermon, { isLoading: updating }] = useUpdateSermonMutation();
  const saving = creating || updating;

  // A field's error goes as soon as it's changed; the rest wait for the next save.
  const clearError = (key: string) =>
    setErrors((current) => {
      if (!(key in current)) return current;
      const rest = { ...current };
      delete rest[key];
      return rest;
    });

  const set = <K extends keyof AdminSermonInput>(key: K, value: AdminSermonInput[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    clearError(key);
    setDirty(true);
  };

  // Asks before leaving with unsaved changes (closing the tab or reloading).
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // The catalogue's shared placeholder text, still in the description.
  const placeholder = Boolean(sermon?.missing.includes("description") && sermon.description);

  // Everything but the thumbnail and the source is required, on every save: a new sermon and an old one alike, so the
  // catalogue's incomplete sermons are completed the next time anyone edits them.
  const validate = (): Record<string, string> => {
    const found: Record<string, string> = {};
    const description = values.description.trim();
    if (!values.title.trim()) found.title = "Give the sermon a title.";
    if (!values.speakerId) found.speakerId = "Choose the speaker.";
    if (values.categoryIds.length === 0) found.categoryIds = "Choose at least one category.";
    if (values.scriptures.length === 0) found.scriptures = "Add at least one passage.";
    if (!description) found.description = "Write a description.";
    else if (placeholder && description === sermon?.description.trim()) found.description = "This is the catalogue's placeholder text. Write this sermon's own description.";
    if (!values.hasAudio) found.audio = "Add the recording.";
    else if (isNew && audioFile) {
      const problem = audioProblem(audioFile) ?? (values.durationSeconds ? null : UNKNOWN_LENGTH);
      if (problem) found.audio = problem;
    }
    if (values.status === "scheduled" && (!values.publishedAt || new Date(values.publishedAt) <= new Date())) {
      found.publishedAt = "Choose a time in the future.";
    }
    return found;
  };

  const save = async () => {
    setFormError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) {
      setFormError("Some fields need another look.");
      return;
    }
    const input = { ...values, title: values.title.trim(), description: values.description.trim(), source: values.source.trim() };
    try {
      if (sermon) {
        await updateSermon({ id: sermon.id, input, before: { categoryIds: sermon.categoryIds, scriptures: sermon.scriptures, durationSeconds: sermon.durationSeconds } }).unwrap();
        setDirty(false);
        toast.success(values.status === sermon.status ? "Changes saved" : values.status === "published" ? "Published" : values.status === "scheduled" ? "Scheduled" : "Moved to drafts");
        router.push(ADMIN_ROUTES.sermon(sermon.id));
      } else {
        if (!audioFile) return;
        const thumbnail = values.thumbnailUrl ? await blobFromDataUrl(values.thumbnailUrl) : null;
        await createSermon({ input, audio: audioFile, thumbnail }).unwrap();
        setDirty(false);
        toast.success(
          `${values.status === "draft" ? "Draft uploaded" : values.status === "scheduled" ? "Sermon uploaded and scheduled" : "Sermon uploaded"}. It shows in the list once the server has processed it.`,
          { duration: 6000 }
        );
        router.replace(ADMIN_ROUTES.sermons);
      }
    } catch (failure) {
      const { details } = toApiError(failure);
      if (details) setErrors(Object.fromEntries(Object.entries(details).map(([field, messages]) => [formField(field), `${messages[0][0].toUpperCase()}${messages[0].slice(1)}.`])));
      setFormError(adminErrorMessage(failure, "Couldn't save. Try again."));
    }
  };

  const titleError = errors.title;
  const descriptionError = errors.description;

  return (
    <>
      <nav aria-label="Breadcrumb" className="-mb-2 flex items-center gap-1.5 text-sm text-muted">
        <Link href={ADMIN_ROUTES.sermons} className="font-medium hover:text-foreground">
          Sermons
        </Link>
        <ChevronRight className="size-4 shrink-0" aria-hidden />
        {sermon ? (
          <>
            <Link href={ADMIN_ROUTES.sermon(sermon.id)} className="truncate font-medium hover:text-foreground">
              {sermon.title}
            </Link>
            <ChevronRight className="size-4 shrink-0" aria-hidden />
            <span aria-current="page" className="text-foreground">
              Edit
            </span>
          </>
        ) : (
          <span aria-current="page" className="truncate text-foreground">
            New sermon
          </span>
        )}
      </nav>

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[1.875rem]">{isNew ? "Upload sermon" : "Edit sermon"}</h1>
          {sermon && <SermonStatusBadge status={sermon.status} />}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link href={sermon ? ADMIN_ROUTES.sermon(sermon.id) : ADMIN_ROUTES.sermons} className={secondaryButton}>
            Cancel
          </Link>
          <button type="button" onClick={() => void save()} disabled={saving} className={primaryButton}>
            {saving ? (isNew ? "Uploading…" : "Saving…") : isNew ? "Save sermon" : "Save changes"}
          </button>
        </div>
      </header>

      {formError && <FormError>{formError}</FormError>}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Card aria-label="Details" className="flex flex-col gap-6 p-5 sm:p-6">
          <Field id="sermon-title" label="Title" error={titleError} aside={`${values.title.length} / ${TITLE_MAX}`}>
            <Input
              id="sermon-title"
              value={values.title}
              maxLength={TITLE_MAX}
              onChange={(event) => set("title", event.target.value)}
              invalid={Boolean(titleError)}
              aria-describedby={describedBy("sermon-title", titleError)}
            />
          </Field>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field id="sermon-speaker" label="Speaker" error={errors.speakerId}>
              <SpeakerPicker
                id="sermon-speaker"
                speakers={speakers}
                value={values.speakerId}
                onChange={(speakerId) => set("speakerId", speakerId)}
                invalid={Boolean(errors.speakerId)}
                describedBy={describedBy("sermon-speaker", errors.speakerId)}
                loading={speakersLoading}
              />
            </Field>
            <Field id="sermon-language" label="Language">
              <Select id="sermon-language" value={values.language} onChange={(event) => set("language", event.target.value)}>
                {[...new Set([values.language, ...LANGUAGES])].map((language) => (
                  <option key={language}>{language}</option>
                ))}
              </Select>
            </Field>
          </div>

          <CategoryPicker value={values.categoryIds} categories={categories} loading={categoriesLoading} error={errors.categoryIds} onChange={(next) => set("categoryIds", next)} />

          <ScripturePicker value={values.scriptures} onChange={(next) => set("scriptures", next)} error={errors.scriptures} />

          <Field
            id="sermon-description"
            label="Description"
            aside={`Searchable · ${values.description.length} / ${DESCRIPTION_MAX}`}
            error={descriptionError}
            hint={placeholder ? "This is the catalogue's placeholder text: other sermons share it word for word." : undefined}
          >
            <TextArea
              id="sermon-description"
              rows={5}
              maxLength={DESCRIPTION_MAX}
              value={values.description}
              placeholder="What is this sermon about? Two or three sentences listeners will read before pressing play."
              onChange={(event) => set("description", event.target.value)}
              invalid={Boolean(descriptionError)}
              aria-describedby={describedBy("sermon-description", descriptionError, placeholder)}
            />
          </Field>

          <Field id="sermon-source" label="Source (optional)">
            <Input
              id="sermon-source"
              value={values.source}
              placeholder="Where the recording comes from, e.g. a ministry or event"
              onChange={(event) => set("source", event.target.value)}
            />
          </Field>
        </Card>

        <aside className="flex flex-col gap-5" aria-label="Audio, artwork and publishing">
          <AudioCard
            sermonId={sermon?.id}
            hasAudio={values.hasAudio}
            fileName={values.audioFileName}
            durationSeconds={values.durationSeconds}
            error={errors.audio}
            // The API takes a recording only with a new sermon.
            onReplace={
              isNew
                ? (file, duration) => {
                    setAudioFile(file);
                    // Its own length, or none: never the previous file's.
                    setValues((current) => ({ ...current, hasAudio: true, audioFileName: file.name, durationSeconds: duration }));
                    setErrors((current) => {
                      const rest = { ...current };
                      delete rest.audio;
                      const problem = audioProblem(file) ?? (duration ? null : UNKNOWN_LENGTH);
                      return problem ? { ...rest, audio: problem } : rest;
                    });
                    setDirty(true);
                  }
                : undefined
            }
            note={isNew ? undefined : "Replacing the recording isn't available yet."}
            // A saved sermon without a length gets the one read from its recording, saved with the other changes.
            onDuration={(seconds) => setValues((current) => (current.durationSeconds ? current : { ...current, durationSeconds: seconds }))}
          />
          <ThumbnailCard
            value={values.thumbnailUrl}
            onChange={isNew ? (next) => set("thumbnailUrl", next) : undefined}
            note={isNew ? undefined : "Changing the artwork isn't available yet."}
          />
          <PublishingCard
            status={values.status}
            publishedAt={values.publishedAt}
            sermon={sermon}
            error={errors.publishedAt ?? errors.status}
            onStatus={(status) => {
              setDirty(true);
              setValues((current) => {
                // Scheduling starts from tomorrow at 7:00, a common time for a morning release.
                if (status === "scheduled" && current.status !== "scheduled") {
                  const tomorrow = new Date();
                  tomorrow.setDate(tomorrow.getDate() + 1);
                  tomorrow.setHours(7, 0, 0, 0);
                  return { ...current, status, publishedAt: tomorrow.toISOString() };
                }
                if (status === "scheduled") return { ...current, status };
                // Published keeps its original date; the API sets it when a sermon is first published.
                return { ...current, status, publishedAt: sermon?.status === "published" ? sermon.publishedAt : null };
              });
            }}
            onWhen={(iso) => set("publishedAt", iso)}
          />
          {sermon && (
            <button type="button" className={`${dangerButton} self-start`} onClick={() => setConfirmDelete(true)}>
              Delete this sermon
            </button>
          )}
        </aside>
      </div>

      {sermon && (
        <DeleteSermonDialog
          sermon={sermon}
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          onDeleted={() => {
            setDirty(false);
            router.replace(ADMIN_ROUTES.sermons);
          }}
        />
      )}
    </>
  );
}

const STATUS_OPTIONS: { value: SermonStatus; label: string; hint?: string }[] = [
  { value: "draft", label: "Draft", hint: "only admins see it" },
  { value: "published", label: "Published" },
  { value: "scheduled", label: "Schedule for later" },
];

function PublishingCard({
  status,
  publishedAt,
  sermon,
  error,
  onStatus,
  onWhen,
}: {
  status: SermonStatus;
  publishedAt: string | null;
  sermon?: AdminSermon;
  error?: string;
  onStatus: (status: SermonStatus) => void;
  onWhen: (iso: string | null) => void;
}) {
  return (
    <Card aria-labelledby="publish-title" className="flex flex-col gap-4 p-5">
      <h2 id="publish-title" className="text-base font-semibold text-foreground">
        Publishing
      </h2>
      <fieldset className="flex flex-col gap-1">
        <legend className="sr-only">Status</legend>
        {STATUS_OPTIONS.map((option) => (
          <label key={option.value} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-[0.9375rem] text-foreground">
            <input
              type="radio"
              name="status"
              value={option.value}
              checked={status === option.value}
              onChange={() => onStatus(option.value)}
              className="size-5 border-gray-300 text-brand-500 focus:ring-2 focus:ring-brand-100 focus:ring-offset-0"
            />
            <span>
              {option.label}
              {option.hint && <span className="text-muted"> · {option.hint}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      {status === "scheduled" && (
        <Field id="publish-when" label="Goes live" error={error}>
          <Input
            id="publish-when"
            type="datetime-local"
            value={toLocalInput(publishedAt)}
            min={toLocalInput(new Date().toISOString())}
            onChange={(event) => onWhen(fromLocalInput(event.target.value))}
            invalid={Boolean(error)}
            aria-describedby={describedBy("publish-when", error)}
          />
        </Field>
      )}
      {sermon && (
        <p className="text-sm text-muted">
          {sermon.status === "published"
            ? `Published ${formatDate(sermon.publishedAt)}`
            : sermon.status === "scheduled"
              ? `Goes live ${formatDateTime(sermon.publishedAt)}`
              : "Not published"}
          {sermon.updatedBy ? ` · last edited by ${sermon.updatedBy}` : ""}
        </p>
      )}
    </Card>
  );
}
