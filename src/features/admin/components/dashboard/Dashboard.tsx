"use client";

import { useState } from "react";
import Link from "next/link";
import { AlignLeft, Flag, Image as ImageIcon, Plus, Tag, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Skeleton } from "@/shared/ui/skeleton/Skeleton";
import { useGetAdminSpeakersQuery, useGetListeningActivityQuery, useGetOverviewQuery } from "../../api/adminApi";
import type { ListeningDay, ListeningPeriod } from "../../types";
import { formatAgo, formatMinutes, plural } from "../../lib/format";
import { ADMIN_ROUTES } from "../../lib/routes";
import { Card, CardHeader } from "../ui/Card";
import PageHeader from "../ui/PageHeader";
import { ErrorPanel } from "../ui/states";
import { primaryButton, smallButton, textLink } from "../ui/styles";
import Thumb from "../ui/Thumb";

// The admin's front page: catalogue counts and this week's listening, what needs fixing (each with a button to the
// fix), a listening chart, and the latest sermons.
export default function Dashboard() {
  const { data: overview, isLoading, error, refetch } = useGetOverviewQuery();
  const { data: speakers } = useGetAdminSpeakersQuery();
  const speakerName = (id: string | null) => speakers?.find((speaker) => speaker.id === id)?.name ?? "Unknown speaker";

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="How the catalogue is doing, and what needs a hand today."
        actions={
          <Link href={ADMIN_ROUTES.newSermon} className={primaryButton}>
            <Plus className="size-4.5" strokeWidth={2} aria-hidden />
            Upload sermon
          </Link>
        }
      />

      {error ? (
        <ErrorPanel error={error} onRetry={() => void refetch()} />
      ) : (
        <>
          <section aria-label="Catalogue at a glance" className="grid grid-cols-1 gap-4 xsm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Published sermons" value={overview?.publishedCount} note={overview && `across ${plural(overview.speakerCount, "speaker")}`} loading={isLoading} />
            <Stat label="Categories" value={overview?.categoryCount} note="shown on Home and the landing page" loading={isLoading} />
            <Stat
              label="Plays this week"
              value={overview?.playsThisWeek ?? undefined}
              note={overview && (overview.playsThisWeek === null ? "couldn't load listening stats" : "counted after 30 seconds of listening")}
              loading={isLoading}
            />
            <Stat
              label="New listeners this week"
              value={overview?.newListenersThisWeek ?? undefined}
              note={overview && (overview.newListenersThisWeek === null ? "couldn't load listening stats" : "accounts created this week")}
              loading={isLoading}
            />
          </section>

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <NeedsAttention overview={overview} loading={isLoading} />
            <ListeningChart />
          </div>

          <Card aria-labelledby="recent-title">
            <CardHeader
              title="Recently published"
              titleId="recent-title"
              aside={
                <Link href={ADMIN_ROUTES.sermons} className={cn(textLink, "text-sm")}>
                  All sermons
                </Link>
              }
            />
            <ul className="grid grid-cols-1 md:grid-cols-3">
              {(overview?.recentlyPublished ?? []).map((sermon) => (
                <li key={sermon.id} className="border-b border-border last:border-b-0 md:border-b-0">
                  <Link href={ADMIN_ROUTES.sermon(sermon.id)} className="flex items-center gap-3.5 px-5 py-4 transition hover:bg-gray-50 sm:px-6">
                    <Thumb id={sermon.id} src={sermon.thumbnailUrl} />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-semibold text-foreground">{sermon.title}</span>
                      <span className="truncate text-[0.8125rem] text-muted">
                        {speakerName(sermon.speakerId)} · {formatMinutes(sermon.durationSeconds)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
              {isLoading && <li className="px-6 py-6 text-sm text-muted">Loading…</li>}
              {overview && overview.recentlyPublished.length === 0 && <li className="px-6 py-6 text-sm text-muted">Nothing published yet.</li>}
            </ul>
          </Card>
        </>
      )}
    </>
  );
}

function Stat({ label, value, note, loading }: { label: string; value?: number; note?: string | false; loading: boolean }) {
  return (
    <div className="flex flex-col gap-2 rounded-[18px] border border-border bg-surface p-5">
      <span className="text-[0.8125rem] text-muted">{label}</span>
      {loading ? (
        <Skeleton className="h-[2.125rem] w-16 bg-gray-100" />
      ) : value === undefined ? (
        // Not available (the stats couldn't be loaded).
        <span className="text-[2.125rem] font-semibold leading-none text-gray-400">
          <span aria-hidden>—</span>
          <span className="sr-only">Not available</span>
        </span>
      ) : (
        <span className="text-[2.125rem] font-semibold leading-none tabular-nums text-foreground">{value.toLocaleString("en-GB")}</span>
      )}
      <span className="text-[0.8125rem] text-muted">{note || " "}</span>
    </div>
  );
}

interface AttentionItem {
  key: string;
  icon: LucideIcon;
  tone: string;
  title: string;
  body: string;
  action: string;
  href: string;
}

function NeedsAttention({ overview, loading }: { overview?: ReturnType<typeof useGetOverviewQuery>["data"]; loading: boolean }) {
  const items: AttentionItem[] = [];
  if (overview) {
    const { noCategory, noThumbnail, placeholderDescriptions, openReports } = overview.attention;
    if (noCategory.count > 0) {
      const more = noCategory.count - noCategory.examples.length;
      items.push({
        key: "category",
        icon: Tag,
        tone: "bg-error-50 text-error-600",
        title: `${plural(noCategory.count, "sermon")} ${noCategory.count === 1 ? "has" : "have"} no category`,
        body: `They don't show under any chip. ${noCategory.examples.join(", ")}${more > 0 ? ` and ${more} more` : ""}.`,
        action: "Assign",
        href: ADMIN_ROUTES.sermonsWith({ status: "missing", missing: "category" }),
      });
    }
    if (noThumbnail.count > 0) {
      items.push({
        key: "thumbnail",
        icon: ImageIcon,
        tone: "bg-brand-50 text-brand-500",
        title: `${plural(noThumbnail.count, "sermon")} ${noThumbnail.count === 1 ? "has" : "have"} no thumbnail`,
        body: "Listeners see the category icon instead of artwork.",
        action: "Review",
        href: ADMIN_ROUTES.sermonsWith({ status: "missing", missing: "thumbnail" }),
      });
    }
    if (placeholderDescriptions.count > 0) {
      items.push({
        key: "description",
        icon: AlignLeft,
        tone: "bg-warning-50 text-brand-500",
        title:
          placeholderDescriptions.count > 1
            ? `${placeholderDescriptions.count} descriptions are placeholder text`
            : "A description is placeholder text",
        body: "Search matches on descriptions, so placeholders give odd results.",
        action: "Review",
        href: ADMIN_ROUTES.sermonsWith({ status: "missing", missing: "description" }),
      });
    }
    if (openReports.count > 0) {
      items.push({
        key: "reports",
        icon: Flag,
        tone: "bg-gray-100 text-gray-500",
        title: `${plural(openReports.count, "open report")} from listeners`,
        body: openReports.oldestAt ? `Oldest sent ${formatAgo(openReports.oldestAt).toLowerCase()}.` : "",
        action: "Open",
        href: ADMIN_ROUTES.reports,
      });
    }
  }

  return (
    <Card aria-labelledby="attention-title">
      <CardHeader title="Needs attention" titleId="attention-title" aside={overview && <span className="text-[0.8125rem] text-muted">{plural(items.length, "item")}</span>} />
      {loading ? (
        <div className="flex flex-col gap-3 p-6" aria-hidden>
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-12 bg-gray-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="px-6 py-10 text-center text-sm text-muted">Nothing needs attention. Every sermon has a category, artwork and a description.</p>
      ) : (
        <ul>
          {items.map(({ key, icon: Icon, tone, title, body, action, href }) => (
            <li key={key} className="flex items-center gap-4 border-b border-border px-5 py-4 last:border-b-0 sm:px-6">
              <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", tone)}>
                <Icon className="size-5" strokeWidth={1.75} aria-hidden />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-semibold text-foreground">{title}</span>
                {body && <span className="text-sm text-muted">{body}</span>}
              </div>
              <Link href={href} className={smallButton} aria-label={`${action}: ${title}`}>
                {action}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const PERIODS: { value: ListeningPeriod; label: string }[] = [
  { value: "this_week", label: "This week" },
  { value: "last_30_days", label: "Last 30 days" },
];

// The API's days are calendar dates (YYYY-MM-DD): read them as local midnight, so they don't shift a day.
const dayOf = (date: string) => new Date(`${date}T00:00:00`);
const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
const dayMonth = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const fullDay = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" });
const number = (value: number) => Math.round(value).toLocaleString("en-GB");

// Midweek the API reports only the days so far: the week still gets its seven slots, from its first day, so the bars
// keep their width and the days still to come show empty.
function weekSlots(days: ListeningDay[]): { date: string; day: ListeningDay | null }[] {
  if (days.length === 0 || days.length >= 7) return days.map((day) => ({ date: day.date, day }));
  const first = dayOf(days[0].date);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(first.getFullYear(), first.getMonth(), first.getDate() + index);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return { date: key, day: days.find((day) => day.date === key) ?? null };
  });
}

function ListeningChart() {
  const [period, setPeriod] = useState<ListeningPeriod>("this_week");
  // Plays keep coming in: fetched again when the dashboard is opened, at most once a minute.
  const { data, isFetching, error, refetch } = useGetListeningActivityQuery(period, { refetchOnMountOrArgChange: 60 });
  const activity = data?.period === period ? data : undefined;
  const days = activity?.days ?? [];
  const most = Math.max(1, ...days.map((day) => day.plays));
  const weekly = period === "this_week";
  // Thirty labels don't fit: the first day, the middle one and the last.
  const marks = weekly ? [] : [...new Set([0, Math.floor((days.length - 1) / 2), days.length - 1])].map((index) => days[index]).filter(Boolean);
  const slots = weekly ? weekSlots(days) : days.map((day) => ({ date: day.date, day }));
  const latest = days[days.length - 1]?.date;

  return (
    <Card aria-labelledby="listening-title" className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="listening-title" className="text-[1.0625rem] font-semibold text-foreground sm:text-lg">
          Listening
        </h2>
        <div role="group" aria-label="Period" className="flex rounded-full border border-border p-0.5">
          {PERIODS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={period === option.value}
              onClick={() => setPeriod(option.value)}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium transition",
                period === option.value ? "bg-brand-500 text-white" : "text-muted hover:text-foreground"
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {error && !activity ? (
        <div className="flex flex-col items-start gap-3 py-6">
          <p className="text-sm text-muted">Couldn&rsquo;t load the listening stats.</p>
          <button type="button" className={smallButton} onClick={() => void refetch()}>
            Try again
          </button>
        </div>
      ) : !activity ? (
        <div className="flex flex-col gap-4" aria-hidden>
          <div className="grid grid-cols-3 gap-3">
            {[0, 1, 2].map((cell) => (
              <Skeleton key={cell} className="h-12 bg-gray-100" />
            ))}
          </div>
          <Skeleton className="h-40 bg-gray-100" />
        </div>
      ) : (
        <>
          <dl className={cn("grid grid-cols-3 gap-3", isFetching && "opacity-60")}>
            <Metric label="Plays" value={number(activity.totalPlays)} />
            <Metric label="Minutes listened" value={number(activity.minutesListened)} />
            <Metric label="Completion" value={`${Math.round(activity.completionRate)}%`} />
          </dl>

          {days.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">No listening recorded for this period yet.</p>
          ) : (
            <div>
              <div aria-hidden className={cn("flex h-40 items-end border-b border-border pb-1", weekly ? "gap-2.5" : "gap-[3px]")}>
                {slots.map(({ date, day }) =>
                  day ? (
                    <div
                      key={date}
                      title={`${fullDay.format(dayOf(date))}: ${plural(day.plays, "play")}, ${number(day.minutesListened)} min`}
                      className={cn("flex-1 rounded-t-md rounded-b-[2px]", date === latest ? "bg-brand-500" : "bg-brand-100")}
                      // A day with no plays still shows a sliver, so the days line up.
                      style={{ height: `${Math.max(2, (day.plays / most) * 100)}%` }}
                    />
                  ) : (
                    // A day still to come.
                    <div key={date} className="flex-1" />
                  )
                )}
              </div>
              {weekly ? (
                <div aria-hidden className="mt-2 flex gap-2.5 text-xs text-muted">
                  {slots.map(({ date, day }) => (
                    <span key={date} className={cn("flex-1 text-center", !day && "text-gray-300")}>
                      {weekday.format(dayOf(date))}
                    </span>
                  ))}
                </div>
              ) : (
                <div aria-hidden className="mt-2 flex justify-between text-xs text-muted">
                  {marks.map((day) => (
                    <span key={day.date}>{dayMonth.format(dayOf(day.date))}</span>
                  ))}
                </div>
              )}
              <ul className="sr-only">
                {days.map((day) => (
                  <li key={day.date}>
                    {fullDay.format(dayOf(day.date))}: {plural(day.plays, "play")}, {number(day.minutesListened)} minutes listened
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-sm leading-relaxed text-muted">A play counts once someone has listened for 30 seconds.</p>
        </>
      )}
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums text-foreground">{value}</dd>
    </div>
  );
}
