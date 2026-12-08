"use client";

import Link from "next/link";
import { AlignLeft, Flag, Image as ImageIcon, Plus, Tag, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Skeleton } from "@/shared/ui/skeleton/Skeleton";
import { useGetAdminSpeakersQuery, useGetOverviewQuery } from "../../api/adminApi";
import { formatAgo, formatMinutes, plural } from "../../lib/format";
import { ADMIN_ROUTES } from "../../lib/routes";
import { Card, CardHeader } from "../ui/Card";
import PageHeader from "../ui/PageHeader";
import { ErrorPanel } from "../ui/states";
import { primaryButton, smallButton, textLink } from "../ui/styles";
import Thumb from "../ui/Thumb";

// The admin's front page: catalogue counts, what needs fixing (each with a button to the fix), a listening chart
// once the API reports plays, and the latest sermons.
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
            <Stat label="Plays this week" note="needs a listening-stats endpoint" loading={isLoading} />
            <Stat label="New listeners this week" note="needs a sign-ups endpoint" loading={isLoading} />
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
        // No endpoint reports this yet.
        <span className="text-[2.125rem] font-semibold leading-none text-gray-400">
          <span aria-hidden>—</span>
          <span className="sr-only">Not available yet</span>
        </span>
      ) : (
        <span className="text-[2.125rem] font-semibold leading-none tabular-nums text-foreground">{value}</span>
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

// The chart's shape until the API reports listening: clearly labelled as a sample, never as data.
const SAMPLE = [38, 52, 45, 63, 58, 72, 92];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function ListeningChart() {
  return (
    <Card aria-labelledby="listening-title" className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 id="listening-title" className="text-[1.0625rem] font-semibold text-foreground sm:text-lg">
          Listening this week
        </h2>
        <span className="rounded-full border border-dashed border-gray-300 px-2.5 py-1 text-xs text-muted">Sample shape</span>
      </div>
      <div aria-hidden className="flex h-40 items-end gap-2.5 border-b border-border pb-1">
        {SAMPLE.map((height, index) => (
          <div
            key={DAYS[index]}
            className={cn("flex-1 rounded-t-md rounded-b-[2px]", index === SAMPLE.length - 1 ? "bg-brand-500" : "bg-brand-100")}
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
      <div aria-hidden className="flex justify-between text-xs text-muted">
        {DAYS.map((day) => (
          <span key={day} className="flex-1 text-center">
            {day}
          </span>
        ))}
      </div>
      <p className="text-sm leading-relaxed text-muted">
        Plays, minutes listened and completion rate, once the API reports them. The app already saves each listener&rsquo;s progress, so the raw data exists.
      </p>
    </Card>
  );
}
