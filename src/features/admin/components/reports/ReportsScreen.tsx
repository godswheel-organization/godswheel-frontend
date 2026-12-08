"use client";

import { useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { REPORT_REASONS } from "@/features/reports/lib/reasons";
import { useGetReportsQuery, useSetReportStatusMutation } from "../../api/adminApi";
import { formatAgo, formatMinutes, plural } from "../../lib/format";
import { ADMIN_ROUTES } from "../../lib/routes";
import type { ReportGroup, ReportStatus } from "../../types";
import PageHeader from "../ui/PageHeader";
import { PillButtons } from "../ui/Pills";
import StatusBadge from "../ui/StatusBadge";
import { adminErrorMessage, EmptyState, ErrorPanel, RowSkeletons } from "../ui/states";
import { smallButton } from "../ui/styles";
import { env } from "@/lib/env";

const reasonLabel = (reason: string) => REPORT_REASONS.find((r) => r.value === reason)?.label ?? reason;

const EMPTY: Record<ReportStatus, string> = {
  open: "No open reports. Nice.",
  resolved: "Nothing resolved yet.",
  dismissed: "Nothing dismissed.",
};

// Problems listeners flagged from a sermon's menu, and messages from "Contact us".
export default function ReportsScreen() {
  const [status, setStatus] = useState<ReportStatus>("open");
  const { data, isLoading, error, refetch } = useGetReportsQuery(status);

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={
          env.NEXT_PUBLIC_USE_MOCK_API
            ? "Problems listeners flagged from a sermon’s menu. In mock mode, a few examples sit alongside any you send from the app."
            : "Problems listeners flagged from a sermon’s menu."
        }
      />
      <PillButtons
        label="Report status"
        active={status}
        onChange={setStatus}
        pills={[
          { value: "open", label: "Open", count: data?.counts.open },
          { value: "resolved", label: "Resolved", count: data?.counts.resolved },
          { value: "dismissed", label: "Dismissed", count: data?.counts.dismissed },
        ]}
      />
      {error ? (
        <ErrorPanel error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <div className="overflow-hidden rounded-[20px] border border-border bg-surface">
          <RowSkeletons rows={3} />
        </div>
      ) : data.groups.length === 0 ? (
        <div className="rounded-[20px] border border-border bg-surface">
          <EmptyState title={EMPTY[status]} />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {data.groups.map((group) => (
            <ReportCard key={group.id} group={group} />
          ))}
        </div>
      )}
    </>
  );
}

function ReportCard({ group }: { group: ReportGroup }) {
  const [setStatus, { isLoading }] = useSetReportStatusMutation();
  const reportIds = group.reports.map((r) => r.id);

  const change = async (status: ReportStatus, done: string) => {
    try {
      await setStatus({ reportIds, status }).unwrap();
      toast.success(done);
    } catch (failure) {
      toast.error(adminErrorMessage(failure));
    }
  };

  const listeners = group.reports.length;
  return (
    <article className="flex flex-col gap-4 rounded-[20px] border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <StatusBadge tone={group.status === "open" ? "danger" : group.status === "resolved" ? "success" : "neutral"}>{reasonLabel(group.reason)}</StatusBadge>
        <span className="text-sm text-muted">
          {formatAgo(group.lastAt)} · {plural(listeners, "listener")}
        </span>
      </div>
      <div>
        <h2 className="text-lg font-semibold text-foreground">{group.sermon?.title ?? "General message"}</h2>
        {group.sermon && (
          <p className="text-sm text-muted">
            {group.sermon.speakerName ?? "Unknown speaker"} · {formatMinutes(group.sermon.durationSeconds)}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        {group.reports.map((report) => (
          <blockquote key={report.id} className="rounded-xl border-l-4 border-gray-200 bg-gray-25 px-4 py-3 text-[0.9375rem] text-gray-700">
            {report.details ? `“${report.details}”` : <span className="text-muted">No details given.</span>}
            <footer className="mt-1 text-xs text-muted">
              {formatAgo(report.createdAt)}
              {report.email && (
                <>
                  {" · reply to "}
                  <a href={`mailto:${report.email}`} className="underline underline-offset-2">
                    {report.email}
                  </a>
                </>
              )}
            </footer>
          </blockquote>
        ))}
      </div>
      <div className="flex flex-wrap gap-2.5">
        {group.sermon && (
          <Link href={ADMIN_ROUTES.sermon(group.sermon.id)} className={smallButton}>
            Open sermon
          </Link>
        )}
        {group.status === "open" ? (
          <>
            <button type="button" className={smallButton} disabled={isLoading} onClick={() => void change("resolved", "Marked resolved")}>
              Mark resolved
            </button>
            <button type="button" className={smallButton} disabled={isLoading} onClick={() => void change("dismissed", "Dismissed")}>
              Dismiss
            </button>
          </>
        ) : (
          <button type="button" className={smallButton} disabled={isLoading} onClick={() => void change("open", "Reopened")}>
            Reopen
          </button>
        )}
      </div>
    </article>
  );
}
