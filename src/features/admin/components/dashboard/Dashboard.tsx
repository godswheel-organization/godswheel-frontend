"use client";

import { useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { AlignLeft, Check, CircleCheck, Flag, Plus, Tag, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Skeleton } from "@/shared/ui/skeleton/Skeleton";
import { useGetAdminSpeakersQuery, useGetListeningActivityQuery, useGetOverviewQuery } from "../../api/adminApi";
import type { AdminOverview, ListeningDay, ListeningPeriod } from "../../types";
import { formatAgo, formatMinutes, plural } from "../../lib/format";
import { listeningSlots } from "../../lib/listeningSlots";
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
              note={overview && (overview.playsThisWeek === null ? "couldn't load listening stats" : "since Monday, each with 30+ seconds heard")}
              loading={isLoading}
            />
            <Stat
              label="New listeners this week"
              value={overview?.newListenersThisWeek ?? undefined}
              note={overview && (overview.newListenersThisWeek === null ? "couldn't load listening stats" : "accounts created this week")}
              loading={isLoading}
            />
          </section>

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
             <ListeningChart />
            <NeedsAttention overview={overview} loading={isLoading} />
           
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

// What Needs attention looks for, listed (each ticked) when there's nothing to do. Placeholder descriptions aren't
// here: nothing detects them yet (the overview's count is always 0), so ticking them would claim a check never made.
const ATTENTION_CHECKS = ["Every sermon has a category", "No listener reports waiting"];

function NeedsAttention({ overview, loading }: { overview?: AdminOverview; loading: boolean }) {
  const items: AttentionItem[] = [];
  if (overview) {
    const { noCategory, placeholderDescriptions, pendingReports } = overview.attention;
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
    if (pendingReports.count > 0) {
      items.push({
        key: "reports",
        icon: Flag,
        tone: "bg-gray-100 text-gray-500",
        title: `${plural(pendingReports.count, "report")} from listeners ${pendingReports.count === 1 ? "is" : "are"} waiting`,
        body: pendingReports.oldestAt ? `Oldest sent ${formatAgo(pendingReports.oldestAt).toLowerCase()}.` : "",
        action: "Review",
        href: ADMIN_ROUTES.reports,
      });
    }
  }

  return (
    <Card aria-labelledby="attention-title">
      <CardHeader
        title="Needs attention"
        titleId="attention-title"
        aside={
          overview &&
          (items.length > 0 ? (
            <span className="text-[0.8125rem] text-muted">{plural(items.length, "item")}</span>
          ) : (
            <span className="text-[0.8125rem] font-medium text-success-700">All clear</span>
          ))
        }
      />
      {loading ? (
        <div className="flex flex-col gap-3 p-6" aria-hidden>
          {[0, 1, 2].map((row) => (
            <Skeleton key={row} className="h-12 bg-gray-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-5 px-6 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-success-50 text-success-600">
            <CircleCheck className="size-6" strokeWidth={1.75} aria-hidden />
          </span>
          <div className="flex flex-col gap-1">
            <p className="font-semibold text-foreground">You&rsquo;re all caught up</p>
            <p className="text-sm text-muted">Nothing in the catalogue needs fixing right now.</p>
          </div>
          <ul aria-label="Checked" className="flex w-full max-w-xs flex-col gap-2.5 rounded-xl border border-border bg-gray-25 p-4 text-left text-sm text-gray-700">
            {ATTENTION_CHECKS.map((check) => (
              <li key={check} className="flex items-center gap-2.5">
                <Check className="size-4 shrink-0 text-success-600" strokeWidth={2.25} aria-hidden />
                {check}
              </li>
            ))}
          </ul>
        </div>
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


// What the bars show. Completion stays a figure: a day with one play would swing between 0% and 100%.
type ListeningMetric = "plays" | "minutes";

// A round top for the scale (1, 2 or 5 times a power of ten), so the gridline reads as a plain number.
function niceMax(value: number): number {
  if (!(value > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 5, 10].find((multiple) => value <= multiple * power) ?? 10;
  return step * power;
}

function ListeningChart() {
  const [period, setPeriod] = useState<ListeningPeriod>("this_week");
  const [metric, setMetric] = useState<ListeningMetric>("plays");
  // Plays keep coming in: fetched again when the dashboard is opened, at most once a minute.
  const { data, isFetching, error, refetch } = useGetListeningActivityQuery(period, { refetchOnMountOrArgChange: 60 });
  const activity = data?.period === period ? data : undefined;
  const days = activity?.days ?? [];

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
          {/* Plays and Minutes listened choose what the bars show. */}
          <div role="group" aria-label="Show in the chart" className={cn("grid grid-cols-3 gap-2 sm:gap-3", isFetching && "opacity-60")}>
            <Metric label="Plays" value={number(activity.totalPlays)} selected={metric === "plays"} onSelect={() => setMetric("plays")} />
            <Metric
              label="Minutes listened"
              value={number(activity.minutesListened)}
              selected={metric === "minutes"}
              onSelect={() => setMetric("minutes")}
            />
            <Metric label="Completion" value={`${Math.round(activity.completionRate)}%`} />
          </div>

          {days.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">No listening recorded for this period yet.</p>
          ) : (
            <ListeningBars days={days} weekly={period === "this_week"} metric={metric} />
          )}

          <p className="text-sm leading-relaxed text-muted">
            A play counts at 30 seconds heard, and is complete at 90%. Skipped parts don&rsquo;t count.
          </p>
        </>
      )}
    </Card>
  );
}

// A headline figure. With onSelect it's also the switch for what the bars show.
function Metric({ label, value, selected, onSelect }: { label: string; value: string; selected?: boolean; onSelect?: () => void }) {
  const content = (
    <>
      <span className={cn("text-xs", selected ? "font-medium text-brand-500" : "text-muted")}>{label}</span>
      <span className="text-lg font-semibold tabular-nums text-foreground sm:text-xl">{value}</span>
    </>
  );
  if (!onSelect) return <div className="flex min-w-0 flex-col gap-1 px-2 py-1.5 sm:px-2.5">{content}</div>;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "flex min-w-0 flex-col items-start gap-1 rounded-xl border px-2 py-1.5 text-left transition sm:px-2.5",
        selected ? "border-brand-200 bg-brand-50" : "border-transparent hover:bg-gray-50"
      )}
    >
      {content}
    </button>
  );
}

const METRIC_LABEL: Record<ListeningMetric, string> = { plays: "Plays per day", minutes: "Minutes listened per day" };
const valueOf = (day: ListeningDay, metric: ListeningMetric) => (metric === "plays" ? day.plays : day.minutesListened);

// One column per day, from a single baseline, against a round top value. Hovering a day (anywhere in its column) or
// moving through the days with the arrow keys shows that day's plays, minutes and completion. The list after it
// gives every day's numbers to a screen reader.
function ListeningBars({ days, weekly, metric }: { days: ListeningDay[]; weekly: boolean; metric: ListeningMetric }) {
  const [active, setActive] = useState<number | null>(null);
  const slots = listeningSlots(days, weekly);
  const top = niceMax(Math.max(0, ...days.map((day) => valueOf(day, metric))));
  // 0, the middle (when it's a whole number: no half plays) and the top.
  const ticks = Number.isInteger(top / 2) ? [0, top / 2, top] : [0, top];
  // Today (the last day that has happened, a UTC date as the API's are) stands out.
  const latest = slots.findLast((slot) => slot.day)?.date;
  // Thirty labels don't fit: the first day, the middle one and the last.
  const marks = weekly ? [] : [...new Set([0, Math.floor((slots.length - 1) / 2), slots.length - 1])].map((index) => slots[index]);
  // Only days that have happened can be pointed at.
  const filled = slots.flatMap((slot, index) => (slot.day ? [index] : []));
  const shown = active !== null ? slots[active] : null;

  const onKeyDown = (event: KeyboardEvent) => {
    const at = active === null ? filled.length - 1 : filled.indexOf(active);
    const next =
      event.key === "ArrowRight" ? Math.min(filled.length - 1, at + 1)
      : event.key === "ArrowLeft" ? Math.max(0, at - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? filled.length - 1
      : null;
    if (next === null) {
      if (event.key === "Escape") setActive(null);
      return;
    }
    event.preventDefault();
    setActive(filled[next]);
  };

  return (
    <figure>
      <figcaption className="sr-only">{METRIC_LABEL[metric]}</figcaption>
      <div className="flex gap-2">
        {/* The Y axis: its title, read bottom to top, then the values at the gridlines. */}
        <div aria-hidden className="flex h-40 w-4 shrink-0 items-center justify-center">
          <span className="rotate-180 whitespace-nowrap text-xs text-muted [writing-mode:vertical-rl]">{METRIC_LABEL[metric]}</span>
        </div>
        <div aria-hidden className="relative h-40 min-w-5 shrink-0 text-right text-xs tabular-nums text-muted">
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2 leading-none" style={{ bottom: `${(tick / top) * 100}%` }}>
              {number(tick)}
            </span>
          ))}
          {/* Keeps the column as wide as its widest value. */}
          <span className="invisible block leading-none">{number(top)}</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
      <div className="relative">
        <div
          role="group"
          tabIndex={0}
          aria-label={`${METRIC_LABEL[metric]}. Use the arrow keys to go through the days.`}
          onKeyDown={onKeyDown}
          onFocus={() => setActive((current) => current ?? filled[filled.length - 1] ?? null)}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
          className="relative flex h-40 items-stretch rounded-sm border-y border-t-gray-100 border-b-gray-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500"
        >
          {/* The middle gridline (the top one is the border). */}
          {ticks.length > 2 && <div aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-gray-100" />}
          {slots.map(({ date, day }, index) => {
            const value = day ? valueOf(day, metric) : 0;
            return (
              <div
                key={date}
                // The whole column is the target, not just the bar.
                onPointerEnter={() => day && setActive(index)}
                className="relative flex flex-1 items-end justify-center px-[1px]"
              >
                {day && (
                  <div
                    className={cn(
                      "w-full max-w-6 rounded-t-[4px] transition-colors",
                      date === latest ? "bg-brand-500" : active === index ? "bg-brand-300" : "bg-brand-100"
                    )}
                    // A day with nothing still shows a sliver, so the days line up.
                    style={{ height: value > 0 ? `${Math.max(2, (value / top) * 100)}%` : "2px" }}
                  />
                )}
              </div>
            );
          })}
        </div>

        {shown?.day && active !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-1 z-10 w-max min-w-36 rounded-xl border border-border bg-white px-3 py-2 text-xs shadow-theme-lg"
            // Beside the day, never over its bar: to its right in the chart's first half, to its left in the second.
            style={
              active < slots.length / 2
                ? { left: `calc(${((active + 1) / slots.length) * 100}% + 6px)` }
                : { right: `calc(${(1 - active / slots.length) * 100}% + 6px)` }
            }
          >
            <p className="font-medium text-foreground">{fullDay.format(dayOf(shown.date))}</p>
            <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
              <dd className="text-right font-semibold tabular-nums text-foreground">{number(shown.day.plays)}</dd>
              <dt className="text-muted">{shown.day.plays === 1 ? "play" : "plays"}</dt>
              <dd className="text-right font-semibold tabular-nums text-foreground">{number(shown.day.minutesListened)}</dd>
              <dt className="text-muted">minutes listened</dt>
              <dd className="text-right font-semibold tabular-nums text-foreground">{Math.round(shown.day.completionRate)}%</dd>
              <dt className="text-muted">completion</dt>
            </dl>
          </div>
        )}
      </div>

      {weekly ? (
        <div aria-hidden className="flex text-xs text-muted">
          {slots.map(({ date, day }) => (
            <span key={date} className={cn("flex-1 text-center", !day && "text-gray-300")}>
              {weekday.format(dayOf(date))}
            </span>
          ))}
        </div>
      ) : (
        <div aria-hidden className="flex justify-between text-xs text-muted">
          {marks.map((day) => (
            <span key={day.date}>{dayMonth.format(dayOf(day.date))}</span>
          ))}
        </div>
      )}
      <ul className="sr-only">
        {slots.flatMap(({ day }) => (day ? [day] : [])).map((day) => (
          <li key={day.date}>
            {fullDay.format(dayOf(day.date))}: {plural(day.plays, "play")}, {number(day.minutesListened)} minutes listened,{" "}
            {Math.round(day.completionRate)}% completion
          </li>
        ))}
      </ul>
        </div>
      </div>
    </figure>
  );
}
