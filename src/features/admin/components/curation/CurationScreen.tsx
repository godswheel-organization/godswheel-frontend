"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Search, X } from "lucide-react";
import toast from "react-hot-toast";
import { parseReference } from "@/features/bible/lib/reference";
import { localDayNumber, verseOfTheDay } from "@/features/bible/lib/verseOfTheDay";
import { cn } from "@/lib/utils/cn";
import Loader from "@/shared/ui/loaders/Loader";
import { useGetAdminSermonsQuery, useGetAdminSpeakersQuery, useGetCurationQuery, useSaveCurationMutation } from "../../api/adminApi";
import { formatMinutes, localDate } from "../../lib/format";
import { MAX_PICKS, type AdminSermon, type Curation } from "../../types";
import { Card } from "../ui/Card";
import Dialog from "../ui/Dialog";
import { describedBy, Field, Input } from "../ui/fields";
import PageHeader from "../ui/PageHeader";
import { adminErrorMessage, ErrorPanel, FormError } from "../ui/states";
import { iconButton, inputBase, primaryButton, secondaryButton, smallButton } from "../ui/styles";
import Thumb from "../ui/Thumb";
import VerseText from "../ui/VerseText";

// What listeners see first on Home: the lead sermon, the "For your listening" picks and the week's verses.
// Changes stay here until "Publish changes".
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
  return <CurationForm key={JSON.stringify(saved)} saved={saved} />;
}

function CurationForm({ saved }: { saved: Curation }) {
  const [draft, setDraft] = useState<Curation>(saved);
  const [formError, setFormError] = useState<string | null>(null);
  const [picking, setPicking] = useState<"lead" | "pick" | null>(null);
  const [save, { isLoading: saving }] = useSaveCurationMutation();
  const { data: published } = useGetAdminSermonsQuery({ status: "published", pageSize: 100 });
  const { data: speakers = [] } = useGetAdminSpeakersQuery();
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);

  const sermons = published?.items ?? [];
  const byId = (id: string | null) => sermons.find((s) => s.id === id);
  const speakerName = (id: string | null) => speakers.find((s) => s.id === id)?.name ?? "Unknown speaker";
  const newest = sermons[0];

  const publish = async () => {
    setFormError(null);
    if (draft.lead.mode === "pick" && !draft.lead.sermonId) return setFormError("Choose the lead sermon, or switch back to Newest.");
    try {
      await save(draft).unwrap();
      toast.success("Home updated");
    } catch (failure) {
      setFormError(adminErrorMessage(failure, "Couldn't publish the changes. Try again."));
    }
  };

  const movePick = (index: number, step: -1 | 1) =>
    setDraft((current) => {
      const picks = [...current.picks];
      [picks[index], picks[index + step]] = [picks[index + step], picks[index]];
      return { ...current, picks };
    });

  const lead = draft.lead.mode === "pick" ? byId(draft.lead.sermonId) : newest;

  return (
    <>
      <PageHeader
        title="Home and curation"
        subtitle="Choose what listeners see first. With no picks, Home shows the newest sermons."
        actions={
          <>
            {dirty && (
              <button type="button" className={secondaryButton} onClick={() => setDraft(saved)}>
                Discard
              </button>
            )}
            <button type="button" className={primaryButton} disabled={!dirty || saving} onClick={() => void publish()}>
              {saving ? "Publishing…" : "Publish changes"}
            </button>
          </>
        }
      />
      {formError && <FormError>{formError}</FormError>}
      {dirty && !formError && <p className="-mt-2 text-sm text-warning-700 sm:-mt-4">Unpublished changes: listeners still see the last published Home.</p>}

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
                    onClick={() => setDraft((current) => ({ ...current, lead: { ...current.lead, mode } }))}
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

            <div className="flex items-center gap-4 rounded-2xl border border-border bg-gray-25 p-4">
              {lead ? (
                <>
                  <Thumb id={lead.id} src={lead.thumbnailUrl} className="size-16 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium uppercase tracking-[0.08em] text-muted">{draft.lead.mode === "pick" ? "Chosen sermon" : "Latest sermon"}</p>
                    <p className="truncate font-semibold text-foreground">{lead.title}</p>
                    <p className="text-sm text-muted">
                      {speakerName(lead.speakerId)} · {formatMinutes(lead.durationSeconds)}
                    </p>
                  </div>
                </>
              ) : (
                <p className="flex-1 text-sm text-muted">{draft.lead.mode === "pick" ? "No sermon chosen yet." : "Nothing published yet."}</p>
              )}
              {draft.lead.mode === "pick" && (
                <button type="button" className={smallButton} onClick={() => setPicking("lead")}>
                  {lead ? "Change" : "Choose"}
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
                  onChange={(event) => setDraft((current) => ({ ...current, lead: { ...current.lead, until: event.target.value || null } }))}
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
                  const sermon = byId(id);
                  const title = sermon?.title ?? "A sermon that's no longer published";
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
                        <p className={cn("truncate font-semibold", sermon ? "text-foreground" : "text-error-600")}>{title}</p>
                        {sermon && (
                          <p className="text-sm text-muted">
                            {speakerName(sermon.speakerId)} · {formatMinutes(sermon.durationSeconds)}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        className={iconButton}
                        aria-label={`Remove ${title}`}
                        onClick={() => setDraft((current) => ({ ...current, picks: current.picks.filter((pick) => pick !== id) }))}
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

        <VerseCard draft={draft} setDraft={setDraft} />
      </div>

      {picking && (
        <SermonPickerDialog
          title={picking === "lead" ? "Choose the lead sermon" : "Add to “For your listening”"}
          sermons={sermons.filter((s) => picking === "lead" || !draft.picks.includes(s.id))}
          speakerName={speakerName}
          onClose={() => setPicking(null)}
          onPick={(sermon) => {
            setDraft((current) =>
              picking === "lead" ? { ...current, lead: { ...current.lead, mode: "pick", sermonId: sermon.id } } : { ...current, picks: [...current.picks, sermon.id] }
            );
            setPicking(null);
          }}
        />
      )}
    </>
  );
}

function SermonPickerDialog({
  title,
  sermons,
  speakerName,
  onPick,
  onClose,
}: {
  title: string;
  sermons: AdminSermon[];
  speakerName: (id: string | null) => string;
  onPick: (sermon: AdminSermon) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase();
  const shown = sermons.filter((s) => !words || `${s.title} ${speakerName(s.speakerId)}`.toLowerCase().includes(words));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={title} description="Published sermons only." wide>
      <div className="flex flex-col gap-3 pb-3">
        <label className="relative">
          <span className="sr-only">Search sermons</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-gray-500" aria-hidden />
          <input type="search" autoFocus value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by title or speaker" className={cn(inputBase, "pl-11")} />
        </label>
        <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
          {shown.slice(0, 50).map((sermon) => (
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
      </div>
    </Dialog>
  );
}

// ---- Verse of the day ----

const DAYS_AHEAD = 7;
const dayLabel = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" });

function VerseCard({ draft, setDraft }: { draft: Curation; setDraft: (update: (current: Curation) => Curation) => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const days = useMemo(() => {
    const today = new Date();
    return Array.from({ length: DAYS_AHEAD }, (_, offset) => {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
      return { key: localDate(date), date };
    });
  }, []);
  const planned = (key: string) => draft.verses.find((verse) => verse.date === key)?.reference;
  const [today, ...upcoming] = days;
  const todayReference = planned(today.key) ?? verseOfTheDay(localDayNumber(today.date)).reference;

  const setVerse = (date: string, reference: string | null) =>
    setDraft((current) => ({
      ...current,
      verses: [...current.verses.filter((verse) => verse.date !== date), ...(reference ? [{ date, reference }] : [])].sort((a, b) => a.date.localeCompare(b.date)),
    }));

  return (
    <Card aria-labelledby="verse-title" className="flex flex-col gap-5 p-5 sm:p-6">
      <div>
        <h2 id="verse-title" className="text-[1.0625rem] font-semibold text-foreground sm:text-lg">
          Verse of the day
        </h2>
        <p className="mt-0.5 text-sm text-muted">Plan the week ahead. Days left empty use the app&rsquo;s own rotation.</p>
      </div>

      <figure className="flex flex-col gap-3 rounded-2xl bg-brand-500 p-5 text-white">
        <figcaption className="flex items-center justify-between gap-3 text-xs font-medium uppercase tracking-[0.08em] text-white/80">
          <span>Today · {dayLabel.format(today.date)}</span>
          <button type="button" onClick={() => setEditing(today.key)} className="rounded-md px-1.5 py-0.5 normal-case tracking-normal text-white underline underline-offset-4">
            {planned(today.key) ? "Edit" : "Choose"}
          </button>
        </figcaption>
        <blockquote className="font-serif text-lg italic leading-relaxed">
          <VerseText reference={todayReference} quoted />
        </blockquote>
        <p className="text-sm text-white/85">
          {todayReference} · KJV{!planned(today.key) && " · from the rotation"}
        </p>
      </figure>

      <ul className="flex flex-col divide-y divide-border rounded-xl border border-border">
        {upcoming.map(({ key, date }) => {
          const reference = planned(key);
          return (
            <li key={key} className="flex items-center gap-3 px-4 py-3">
              <span className="w-24 shrink-0 text-sm text-muted">{dayLabel.format(date)}</span>
              <span className={cn("min-w-0 flex-1 truncate text-sm", reference ? "font-medium text-foreground" : "text-muted")}>{reference ?? "No verse yet"}</span>
              <button type="button" onClick={() => setEditing(key)} className="text-sm font-medium text-foreground underline underline-offset-4 hover:text-brand-500">
                {reference ? "Edit" : "Add"}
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
          initial={planned(editing) ?? ""}
          onClose={() => setEditing(null)}
          onSave={(reference) => {
            setVerse(editing, reference);
            setEditing(null);
          }}
        />
      )}
    </Card>
  );
}

// A passage's words from the app's own KJV text.
function VerseDialog({ dateLabel, initial, onSave, onClose }: { dateLabel: string; initial: string; onSave: (reference: string | null) => void; onClose: () => void }) {
  const [reference, setReference] = useState(initial);
  const parsed = parseReference(reference);
  const tooLong = parsed && (!parsed.verses || parsed.verses.end - parsed.verses.start > 4);
  const error = reference.trim() && !parsed ? "That isn't a Bible reference. Try “Isaiah 40:31” or “Psalm 23:1-3”." : undefined;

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
          <button type="button" className={primaryButton} disabled={!parsed} onClick={() => onSave(reference.trim())}>
            Use this verse
          </button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4 pb-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (parsed) onSave(reference.trim());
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
            <VerseText reference={reference} quoted />
          </blockquote>
        )}
        {tooLong && <p className="text-sm text-warning-700">Long passages crowd the card on Home. One to five verses read best.</p>}
      </form>
    </Dialog>
  );
}
