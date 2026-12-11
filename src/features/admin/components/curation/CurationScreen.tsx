"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Search, X } from "lucide-react";
import toast from "react-hot-toast";
import { parseReference } from "@/features/bible/lib/reference";
import { localDayNumber, verseOfTheDay } from "@/features/bible/lib/verseOfTheDay";
import { cn } from "@/lib/utils/cn";
import { useDebouncedValue } from "@/shared/hooks/useDebouncedValue";
import Loader from "@/shared/ui/loaders/Loader";
import {
  useDiscardCurationDraftMutation,
  useGetAdminSermonsQuery,
  useGetAdminSpeakersQuery,
  useGetCurationQuery,
  usePublishCurationMutation,
  useSaveCurationDraftMutation,
} from "../../api/adminApi";
import { formatDateTime, formatMinutes, localDate } from "../../lib/format";
import { MAX_PICKS, type AdminSermon, type CuratedSermon, type Curation, type CurationState, type DayVerse } from "../../types";
import { Card } from "../ui/Card";
import Dialog from "../ui/Dialog";
import { describedBy, Field, Input } from "../ui/fields";
import PageHeader from "../ui/PageHeader";
import { adminErrorMessage, ErrorPanel, FormError } from "../ui/states";
import { dangerSolidButton, iconButton, inputBase, primaryButton, secondaryButton, smallButton } from "../ui/styles";
import Thumb from "../ui/Thumb";
import { usePassageText } from "../ui/VerseText";

// What listeners see first on Home: the lead sermon, the "For your listening" picks and the verse of the day.
// Edits are kept as a draft until "Publish changes".
export default function CurationScreen() {
  const { data: saved, isLoading, error, refetch } = useGetCurationQuery();
  if (error) return <ErrorPanel error={error} onRetry={() => void refetch()} />;
  if (isLoading || !saved) {
    return (
      <div className="flex justify-center py-24">
        <Loader label="Loading Home's settings" />
      </div>
    );
  }
  // Every change on the server moves the version on, which starts the form again from what's saved.
  return <CurationForm key={saved.lockVersion} saved={saved} onReload={() => void refetch()} />;
}

// The API's validation errors, by field (e.g. "listeningPicks[2].sermonId"), when it sends them.
function fieldErrors(failure: unknown): Record<string, string[]> {
  const fields = (failure as { data?: { error?: { details?: { fields?: unknown } } } })?.data?.error?.details?.fields;
  return fields && typeof fields === "object" ? (fields as Record<string, string[]>) : {};
}

const sermonProblem = (messages: string[] | undefined) =>
  messages?.length ? (messages.some((message) => message.includes("published")) ? "Not published any more. Remove it to publish." : messages.join(" ")) : null;

function CurationForm({ saved, onReload }: { saved: CurationState; onReload: () => void }) {
  const [draft, setDraft] = useState<Curation>(saved.draft);
  // What's known about each sermon the settings name: from the API, then from the picker.
  const [known, setKnown] = useState<Record<string, CuratedSermon>>(saved.sermons);
  const [formError, setFormError] = useState<string | null>(null);
  const [problems, setProblems] = useState<Record<string, string[]>>({});
  const [conflict, setConflict] = useState(false);
  const [picking, setPicking] = useState<"lead" | "pick" | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [saveDraft, { isLoading: savingDraft }] = useSaveCurationDraftMutation();
  const [publish, { isLoading: publishing }] = usePublishCurationMutation();
  const [discard, { isLoading: discarding }] = useDiscardCurationDraftMutation();
  const { data: newestPage } = useGetAdminSermonsQuery({ status: "published", pageSize: 1 });
  const { data: speakers = [] } = useGetAdminSpeakersQuery();
  const busy = savingDraft || publishing || discarding;

  const edited = JSON.stringify(draft) !== JSON.stringify(saved.draft);
  const unpublished = edited || saved.hasUnpublishedChanges;
  const speakerName = (id: string | null) => speakers.find((s) => s.id === id)?.name ?? "Unknown speaker";
  const fromList = (sermon: AdminSermon): CuratedSermon => ({
    id: sermon.id,
    title: sermon.title,
    speakerName: speakerName(sermon.speakerId),
    durationSeconds: sermon.durationSeconds,
    thumbnailUrl: sermon.thumbnailUrl,
  });

  // Any edit makes the last attempt's errors out of date (a pick's error is by its position).
  const change = (update: (current: Curation) => Curation) => {
    setDraft(update);
    setProblems({});
    setFormError(null);
  };

  const failed = (failure: unknown, fallback: string) => {
    const status = (failure as { status?: unknown })?.status;
    if (status === 409) return setConflict(true);
    const fields = fieldErrors(failure);
    setProblems(fields);
    const aboutSermons = Object.keys(fields).some((field) => field.startsWith("leadSermon.sermonId") || field.startsWith("listeningPicks["));
    setFormError(aboutSermons ? "Some of the chosen sermons can't go on Home. They're marked below." : adminErrorMessage(failure, fallback));
  };

  const ready = () => {
    setFormError(null);
    setConflict(false);
    if (draft.lead.mode === "pick" && !draft.lead.sermonId) {
      setFormError("Choose the lead sermon, or switch back to Newest.");
      return false;
    }
    return true;
  };

  const onSaveDraft = async () => {
    if (!ready()) return;
    try {
      await saveDraft({ draft, lockVersion: saved.lockVersion }).unwrap();
      toast.success("Draft saved");
    } catch (failure) {
      failed(failure, "Couldn't save the draft. Try again.");
    }
  };

  const onPublish = async () => {
    if (!ready()) return;
    try {
      await publish({ draft: edited ? draft : null, lockVersion: saved.lockVersion }).unwrap();
      toast.success("Home updated");
    } catch (failure) {
      failed(failure, "Couldn't publish the changes. Try again.");
    }
  };

  // Unsaved edits only: put the form back. A saved draft: throw it away on the server too.
  const onDiscard = async () => {
    if (!saved.hasUnpublishedChanges) {
      change(() => saved.draft);
      return;
    }
    try {
      await discard({ lockVersion: saved.lockVersion }).unwrap();
      setConfirmDiscard(false);
      toast.success("Changes discarded");
    } catch (failure) {
      setConfirmDiscard(false);
      failed(failure, "Couldn't discard the draft. Try again.");
    }
  };

  const movePick = (index: number, step: -1 | 1) =>
    change((current) => {
      const picks = [...current.picks];
      [picks[index], picks[index + step]] = [picks[index + step], picks[index]];
      return { ...current, picks };
    });

  const newest = newestPage?.items[0];
  const lead = draft.lead.mode === "pick" ? (draft.lead.sermonId ? known[draft.lead.sermonId] : undefined) : newest && fromList(newest);
  const leadProblem = sermonProblem(problems["leadSermon.sermonId"]) ?? (draft.lead.mode === "pick" && draft.lead.sermonId && !lead ? "This sermon has been deleted. Choose another." : null);

  return (
    <>
      <PageHeader
        title="Home & Curation"
        subtitle="Choose what listeners see first. With no picks, Home shows the newest sermons."
        actions={
          <>
            {unpublished && (
              <button type="button" className={secondaryButton} disabled={busy} onClick={() => (saved.hasUnpublishedChanges ? setConfirmDiscard(true) : void onDiscard())}>
                Discard changes
              </button>
            )}
            {edited && (
              <button type="button" className={secondaryButton} disabled={busy} onClick={() => void onSaveDraft()}>
                {savingDraft ? "Saving…" : "Save draft"}
              </button>
            )}
            <button type="button" className={primaryButton} disabled={!unpublished || busy} onClick={() => void onPublish()}>
              {publishing ? "Publishing…" : "Publish changes"}
            </button>
          </>
        }
      />
      {conflict ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-warning-200 bg-warning-25 px-4 py-3 text-sm text-warning-700">
          <p className="min-w-0 flex-1">Someone else changed Home since you opened this page. Reload to see their changes; yours here will be lost.</p>
          <button type="button" className={smallButton} onClick={onReload}>
            Reload
          </button>
        </div>
      ) : (
        formError && <FormError>{formError}</FormError>
      )}
      {!formError && !conflict && <Status edited={edited} saved={saved} />}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-6">
          <Card aria-labelledby="lead-title" className="flex flex-col gap-5 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="lead-title" className="text-[1.0625rem] font-semibold text-foreground sm:text-lg">
                  Lead sermon
                </h2>
                <p className="mt-0.5 text-sm text-muted">The big card at the top of Home and the landing page&rsquo;s player</p>
              </div>
              <div role="radiogroup" aria-label="Lead sermon" className="inline-flex rounded-full border border-gray-300 p-1">
                {(["newest", "pick"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={draft.lead.mode === mode}
                    onClick={() => change((current) => ({ ...current, lead: { ...current.lead, mode } }))}
                    className={cn(
                      "min-h-9 rounded-full px-4 text-sm font-medium transition",
                      draft.lead.mode === mode ? "bg-brand-500 text-white" : "text-gray-700 hover:text-foreground"
                    )}
                  >
                    {mode === "newest" ? "Newest" : "Pick one"}
                  </button>
                ))}
              </div>
            </div>

            <div className={cn("flex items-center gap-4 rounded-2xl border bg-gray-25 p-4", leadProblem ? "border-error-300" : "border-border")}>
              {lead ? (
                <>
                  <Thumb id={lead.id} src={lead.thumbnailUrl} className="size-16 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium uppercase tracking-[0.08em] text-muted">{draft.lead.mode === "pick" ? "Chosen sermon" : "Latest sermon"}</p>
                    <p className="truncate font-semibold text-foreground">{lead.title}</p>
                    <SermonMeta sermon={lead} />
                    {leadProblem && <p className="mt-1 text-sm text-error-700">{leadProblem}</p>}
                  </div>
                </>
              ) : (
                <p className={cn("flex-1 text-sm", leadProblem ? "text-error-700" : "text-muted")}>
                  {leadProblem ?? (draft.lead.mode === "pick" ? "No sermon chosen yet." : "Nothing published yet.")}
                </p>
              )}
              {draft.lead.mode === "pick" && (
                <button type="button" className={smallButton} onClick={() => setPicking("lead")}>
                  {draft.lead.sermonId ? "Change" : "Choose"}
                </button>
              )}
            </div>

            {draft.lead.mode === "pick" && (
              <Field id="lead-until" label="Show until" hint="then go back to the newest sermon. Leave empty for no end.">
                <Input
                  id="lead-until"
                  type="date"
                  className="max-w-56"
                  min={localDate(new Date())}
                  value={draft.lead.until ?? ""}
                  onChange={(event) => change((current) => ({ ...current, lead: { ...current.lead, until: event.target.value || null } }))}
                  aria-describedby={describedBy("lead-until", undefined, true)}
                />
              </Field>
            )}
          </Card>

          <Card aria-labelledby="picks-title" className="flex flex-col">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4 sm:px-6 sm:py-5">
              <div>
                <h2 id="picks-title" className="text-[1.0625rem] font-semibold text-foreground sm:text-lg">
                  For your listening
                </h2>
                <p className="mt-0.5 text-sm text-muted">
                  Reorder with the arrows · {draft.picks.length} of {MAX_PICKS} picks
                </p>
              </div>
              <button type="button" className={smallButton} disabled={draft.picks.length >= MAX_PICKS} onClick={() => setPicking("pick")}>
                <Plus className="size-4" aria-hidden />
                Add sermon
              </button>
            </div>
            {draft.picks.length === 0 ? (
              <p className="px-6 py-10 text-center text-sm text-muted">No picks: Home shows the newest sermons here.</p>
            ) : (
              <ol>
                {draft.picks.map((id, index) => {
                  const sermon = known[id];
                  const title = sermon?.title ?? "A deleted sermon";
                  const problem = sermonProblem(problems[`listeningPicks[${index}].sermonId`]) ?? (sermon ? null : "Remove it to publish.");
                  return (
                    <li key={id} className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0 sm:px-6">
                      <div className="flex flex-col">
                        <button type="button" className={cn(iconButton, "size-7")} disabled={index === 0} onClick={() => movePick(index, -1)} aria-label={`Move ${title} up`}>
                          <ArrowUp className="size-4" aria-hidden />
                        </button>
                        <button
                          type="button"
                          className={cn(iconButton, "size-7")}
                          disabled={index === draft.picks.length - 1}
                          onClick={() => movePick(index, 1)}
                          aria-label={`Move ${title} down`}
                        >
                          <ArrowDown className="size-4" aria-hidden />
                        </button>
                      </div>
                      <span className="w-5 text-sm tabular-nums text-muted">{index + 1}</span>
                      <Thumb id={id} src={sermon?.thumbnailUrl} />
                      <div className="min-w-0 flex-1">
                        <p className={cn("truncate font-semibold", problem ? "text-error-600" : "text-foreground")}>{title}</p>
                        {sermon && <SermonMeta sermon={sermon} />}
                        {problem && <p className="text-sm text-error-700">{problem}</p>}
                      </div>
                      <button
                        type="button"
                        className={iconButton}
                        aria-label={`Remove ${title}`}
                        onClick={() => change((current) => ({ ...current, picks: current.picks.filter((pick) => pick !== id) }))}
                      >
                        <X className="size-5" aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>

        <VerseCard draft={draft} change={change} />
      </div>

      {picking && (
        <SermonPickerDialog
          title={picking === "lead" ? "Choose the lead sermon" : "Add to “For your listening”"}
          exclude={picking === "pick" ? draft.picks : []}
          speakerName={speakerName}
          onClose={() => setPicking(null)}
          onPick={(sermon) => {
            setKnown((current) => ({ ...current, [sermon.id]: fromList(sermon) }));
            change((current) =>
              picking === "lead" ? { ...current, lead: { ...current.lead, mode: "pick", sermonId: sermon.id } } : { ...current, picks: [...current.picks, sermon.id] }
            );
            setPicking(null);
          }}
        />
      )}

      <Dialog
        open={confirmDiscard}
        onOpenChange={(open) => !discarding && setConfirmDiscard(open)}
        title="Discard the draft?"
        footer={
          <>
            <button type="button" className={secondaryButton} disabled={discarding} onClick={() => setConfirmDiscard(false)}>
              Keep the draft
            </button>
            <button type="button" className={dangerSolidButton} disabled={discarding} onClick={() => void onDiscard()}>
              {discarding ? "Discarding…" : "Discard changes"}
            </button>
          </>
        }
      >
        <p className="pb-2 text-sm text-gray-700">
          Every change that isn&rsquo;t published is thrown away, including a draft another admin saved. Home stays as listeners see it now.
        </p>
      </Dialog>
    </>
  );
}

// Where the settings stand, under the header.
function Status({ edited, saved }: { edited: boolean; saved: CurationState }) {
  const lastPublished = saved.publishedAt ? ` (published ${formatDateTime(saved.publishedAt)})` : "";
  if (edited) return <p className="-mt-2 text-sm text-warning-700 sm:-mt-4">Unsaved changes. Listeners still see the published Home{lastPublished}.</p>;
  if (saved.hasUnpublishedChanges) return <p className="-mt-2 text-sm text-warning-700 sm:-mt-4">Draft saved, not published yet. Listeners still see the published Home{lastPublished}.</p>;
  if (saved.publishedAt) return <p className="-mt-2 text-sm text-muted sm:-mt-4">Published {formatDateTime(saved.publishedAt)}. Listeners see what&rsquo;s below.</p>;
  return null;
}

function SermonMeta({ sermon }: { sermon: CuratedSermon }) {
  const parts = [sermon.speakerName ?? "Unknown speaker", sermon.durationSeconds ? formatMinutes(sermon.durationSeconds) : null].filter(Boolean);
  return <p className="text-sm text-muted">{parts.join(" · ")}</p>;
}

// Published sermons, searched on the server so any of them can be found.
function SermonPickerDialog({
  title,
  exclude,
  speakerName,
  onPick,
  onClose,
}: {
  title: string;
  exclude: string[];
  speakerName: (id: string | null) => string;
  onPick: (sermon: AdminSermon) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim(), 300);
  const { data, isFetching, error, refetch } = useGetAdminSermonsQuery({ status: "published", q: search || undefined, pageSize: 50 });
  const shown = (data?.items ?? []).filter((sermon) => !exclude.includes(sermon.id));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={title} description="Published sermons only." wide>
      <div className="flex flex-col gap-3 pb-3">
        <label className="relative">
          <span className="sr-only">Search sermons</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-gray-500" aria-hidden />
          <input type="search" autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by title" className={cn(inputBase, "pl-11")} />
        </label>
        {error ? (
          <ErrorPanel error={error} onRetry={() => void refetch()} />
        ) : !data ? (
          <div className="flex justify-center py-10">
            <Loader label="Loading sermons" />
          </div>
        ) : (
          <ul className={cn("flex flex-col divide-y divide-border rounded-xl border border-border transition-opacity", isFetching && "opacity-60")} aria-busy={isFetching}>
            {shown.map((sermon) => (
              <li key={sermon.id}>
                <button type="button" onClick={() => onPick(sermon)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-gray-50">
                  <Thumb id={sermon.id} src={sermon.thumbnailUrl} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-foreground">{sermon.title}</span>
                    <span className="block text-sm text-muted">
                      {speakerName(sermon.speakerId)} · {formatMinutes(sermon.durationSeconds)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">No published sermon matches.</li>}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

// ---- Verse of the day ----

const DAYS_AHEAD = 7;
// The API picks the day's verse by the UTC date, so the days here are UTC days.
const dayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const utcKey = (date: Date) => date.toISOString().slice(0, 10);

function VerseCard({ draft, change }: { draft: Curation; change: (update: (current: Curation) => Curation) => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const days = useMemo(() => {
    const now = new Date();
    return Array.from({ length: DAYS_AHEAD }, (_, offset) => {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offset));
      return { key: utcKey(date), date };
    });
  }, []);
  const planned = (key: string) => draft.verses.find((verse) => verse.date === key);
  const [today, ...upcoming] = days;
  const todayVerse = planned(today.key) ?? { ...verseOfTheDay(localDayNumber(new Date())), translation: "KJV" };

  const setVerse = (date: string, verse: Omit<DayVerse, "date"> | null) =>
    change((current) => ({
      ...current,
      verses: [...current.verses.filter((existing) => existing.date !== date), ...(verse ? [{ date, ...verse }] : [])].sort((a, b) => a.date.localeCompare(b.date)),
    }));

  return (
    <Card aria-labelledby="verse-title" className="flex flex-col gap-5 p-5 sm:p-6">
      <div>
        <h2 id="verse-title" className="text-[1.0625rem] font-semibold text-foreground sm:text-lg">
          Verse of the day
        </h2>
        <p className="mt-0.5 text-sm text-muted">Plan the week ahead. Days left empty use the app&rsquo;s own rotation. Days change at midnight UTC.</p>
      </div>

      <figure className="flex flex-col gap-3 rounded-2xl bg-brand-500 p-5 text-white">
        <figcaption className="flex items-center justify-between gap-3 text-xs font-medium uppercase tracking-[0.08em] text-white/80">
          <span>Today · {dayLabel.format(today.date)}</span>
          <button type="button" onClick={() => setEditing(today.key)} className="rounded-md px-1.5 py-0.5 normal-case tracking-normal text-white underline underline-offset-4">
            {planned(today.key) ? "Edit" : "Choose"}
          </button>
        </figcaption>
        <blockquote className="font-serif text-lg italic leading-relaxed">&ldquo;{todayVerse.text}&rdquo;</blockquote>
        <p className="text-sm text-white/85">
          {todayVerse.reference} · {todayVerse.translation}
          {!planned(today.key) && " · from the rotation"}
        </p>
      </figure>

      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
        {upcoming.map(({ key, date }) => {
          const verse = planned(key);
          return (
            <li key={key} className="flex items-center gap-3 px-4 py-3">
              <span className="w-24 shrink-0 text-sm text-muted">{dayLabel.format(date)}</span>
              <span className={cn("min-w-0 flex-1 truncate text-sm", verse ? "font-medium text-foreground" : "text-muted")}>{verse?.reference ?? "No verse yet"}</span>
              <button type="button" onClick={() => setEditing(key)} className="text-sm font-medium text-foreground underline underline-offset-4 hover:text-brand-500">
                {verse ? "Edit" : "Add"}
                <span className="sr-only"> verse for {dayLabel.format(date)}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {editing && (
        <VerseDialog
          key={editing}
          dateLabel={dayLabel.format(days.find((d) => d.key === editing)!.date)}
          initial={planned(editing)?.reference ?? ""}
          onClose={() => setEditing(null)}
          onSave={(verse) => {
            setVerse(editing, verse);
            setEditing(null);
          }}
        />
      )}
    </Card>
  );
}

// A passage's words come from the app's own KJV and are saved with it, so Home shows them as they were chosen.
function VerseDialog({
  dateLabel,
  initial,
  onSave,
  onClose,
}: {
  dateLabel: string;
  initial: string;
  onSave: (verse: Omit<DayVerse, "date"> | null) => void;
  onClose: () => void;
}) {
  const [reference, setReference] = useState(initial);
  const parsed = parseReference(reference);
  const passage = usePassageText(reference);
  const tooLong = parsed && (!parsed.verses || parsed.verses.end - parsed.verses.start > 4);
  const error = reference.trim() && !parsed ? "That isn't a Bible reference. Try “Isaiah 40:31” or “Psalm 23:1-3”." : undefined;
  const use = () => {
    if (passage.status === "ready") onSave({ reference: reference.trim(), translation: "KJV", text: passage.text });
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Verse for ${dateLabel}`}
      footer={
        <>
          {initial && (
            <button type="button" className={`${secondaryButton} mr-auto`} onClick={() => onSave(null)}>
              Clear day
            </button>
          )}
          <button type="button" className={secondaryButton} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={primaryButton} disabled={passage.status !== "ready"} onClick={use}>
            Use this verse
          </button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4 pb-2"
        onSubmit={(event) => {
          event.preventDefault();
          use();
        }}
      >
        <Field id="verse-reference" label="Reference" error={error} hint={!error ? "A verse or a few, e.g. Isaiah 40:31 or Psalm 23:1-3. The text comes from the app's KJV." : undefined}>
          <Input
            id="verse-reference"
            autoFocus
            value={reference}
            onChange={(event) => setReference(event.target.value)}
            invalid={Boolean(error)}
            aria-describedby={describedBy("verse-reference", error, true)}
          />
        </Field>
        {parsed && (
          <blockquote className="rounded-xl border border-border bg-gray-25 p-4 font-serif italic leading-relaxed text-foreground" aria-live="polite">
            {passage.status === "ready" ? `“${passage.text}”` : passage.status === "loading" ? "Loading…" : "Couldn’t load the text. Try again."}
          </blockquote>
        )}
        {tooLong && <p className="text-sm text-warning-700">Long passages crowd the card on Home. One to five verses read best.</p>}
      </form>
    </Dialog>
  );
}
