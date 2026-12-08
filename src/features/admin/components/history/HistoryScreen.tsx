"use client";

import { useGetHistoryQuery } from "../../api/adminApi";
import { formatDateTime } from "../../lib/format";
import type { HistoryEntry } from "../../types";
import { Card } from "../ui/Card";
import PageHeader from "../ui/PageHeader";
import { EmptyState, ErrorPanel, RowSkeletons } from "../ui/states";

const dayHeading = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const timeOnly = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

// Every change admins made, newest first, grouped by day: who did what to which sermon, category or account.
export default function HistoryScreen() {
  const { data: entries, isLoading, error, refetch } = useGetHistoryQuery();

  const days = new Map<string, HistoryEntry[]>();
  for (const entry of entries ?? []) {
    const key = dayHeading.format(new Date(entry.at));
    days.set(key, [...(days.get(key) ?? []), entry]);
  }

  return (
    <>
      <PageHeader title="History" subtitle="Every change made on the admin side, newest first." />
      {error ? (
        <ErrorPanel error={error} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Card>
          <RowSkeletons rows={5} />
        </Card>
      ) : days.size === 0 ? (
        <Card>
          <EmptyState title="No changes yet">Edits, uploads, publishing and account actions will be listed here.</EmptyState>
        </Card>
      ) : (
        [...days].map(([day, items]) => (
          <Card key={day} aria-label={day}>
            <h2 className="border-b border-border px-5 py-3.5 text-sm font-semibold text-gray-700 sm:px-6">{day}</h2>
            <ol>
              {items.map((entry) => (
                <li key={entry.id} className="flex flex-col gap-0.5 border-b border-border px-5 py-3.5 last:border-b-0 sm:flex-row sm:items-baseline sm:gap-4 sm:px-6">
                  <time dateTime={entry.at} title={formatDateTime(entry.at)} className="w-14 shrink-0 text-sm tabular-nums text-muted">
                    {timeOnly.format(new Date(entry.at))}
                  </time>
                  <p className="min-w-0 flex-1 text-[0.9375rem] text-foreground">
                    <span className="font-semibold">{entry.action}</span>
                    {" · "}
                    {entry.target}
                    {entry.detail && <span className="text-muted"> · {entry.detail}</span>}
                  </p>
                  <span className="text-sm text-muted">{entry.adminName}</span>
                </li>
              ))}
            </ol>
          </Card>
        ))
      )}
    </>
  );
}
