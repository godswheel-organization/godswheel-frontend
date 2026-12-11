"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { REPORT_REASONS } from "@/features/reports/lib/reasons";
import { useDeleteReportMutation, useGetReportCountsQuery, useGetReportQuery, useGetReportsQuery, useSetReportStatusMutation } from "../../api/adminApi";
import { formatAgo, formatDateTime } from "../../lib/format";
import { ADMIN_ROUTES } from "../../lib/routes";
import type { ReportStatus, SermonReport } from "../../types";
import Dialog from "../ui/Dialog";
import PageHeader from "../ui/PageHeader";
import Pagination from "../ui/Pagination";
import { PillLinks } from "../ui/Pills";
import StatusBadge, { type BadgeTone } from "../ui/StatusBadge";
import { adminErrorMessage, EmptyState, ErrorPanel, RowSkeletons } from "../ui/states";
import { dangerButton, dangerSolidButton, secondaryButton, smallButton, textLink } from "../ui/styles";

const STATUSES: { value: ReportStatus; label: string; tone: BadgeTone; empty: string }[] = [
  { value: "pending", label: "Pending", tone: "danger", empty: "No reports waiting. Nice." },
  { value: "under_review", label: "Under review", tone: "warning", empty: "Nothing under review." },
  { value: "resolved", label: "Resolved", tone: "success", empty: "Nothing resolved yet." },
  { value: "dismissed", label: "Dismissed", tone: "neutral", empty: "Nothing dismissed." },
];

const statusOf = (status: ReportStatus) => STATUSES.find((s) => s.value === status) ?? STATUSES[0];
const reasonLabel = (report: SermonReport) => REPORT_REASONS.find((r) => r.value === report.reason)?.label ?? "Report";

export function ReportStatusBadge({ status }: { status: ReportStatus }) {
  const { tone, label } = statusOf(status);
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}

// Problems listeners flagged about a sermon, one report each, by status. The tab, page, sermon (?sermon=) and the
// report open in the dialog (?report=) live in the URL, so a link can point at any of them.
export default function ReportsScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const status = STATUSES.find((s) => s.value === searchParams.get("status"))?.value ?? "pending";
  const sermonId = searchParams.get("sermon") ?? undefined;
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const openId = searchParams.get("report");

  const { data, isLoading, isFetching, error, refetch } = useGetReportsQuery({ status, sermonId, page });
  // The counts are for every sermon, so they're left off while the list is narrowed to one.
  const { data: counts } = useGetReportCountsQuery(undefined, { skip: Boolean(sermonId) });

  const hrefWith = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    if (!("page" in changes) && !("report" in changes)) params.delete("page");
    const text = params.toString();
    return text ? `${pathname}?${text}` : pathname;
  };
  const go = (changes: Record<string, string | null>) => router.replace(hrefWith(changes), { scroll: false });

  // The last report on a later page was moved to another status: show the page that's now last.
  const emptyLaterPage = Boolean(data && !isFetching && data.items.length === 0 && page > 1);
  const lastPage = data?.totalPages ?? 1;
  useEffect(() => {
    if (emptyLaterPage) router.replace(hrefWith({ page: lastPage > 1 ? String(lastPage) : null }), { scroll: false });
    // hrefWith reads the current URL; only a newly empty page should move it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emptyLaterPage, lastPage]);

  const sermonTitle = data?.items.find((report) => report.sermon)?.sermon?.title;

  return (
    <>
      <PageHeader title="Reports" subtitle="Problems listeners flagged about a sermon. Each one is sent from the listener's account." />
      <PillLinks
        label="Report status"
        active={status}
        href={(value) => hrefWith({ status: value === "pending" ? null : value })}
        pills={STATUSES.map(({ value, label }) => ({ value, label, count: counts?.[value], alert: value === "pending" }))}
      />
      {sermonId && (
        <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
          <span>
            Reports about <span className="font-medium text-foreground">{sermonTitle ? `“${sermonTitle}”` : "one sermon"}</span>
          </span>
          <Link href={hrefWith({ sermon: null })} scroll={false} className={textLink}>
            Show every sermon
          </Link>
        </p>
      )}
      {error ? (
        <ErrorPanel error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <div className="overflow-hidden rounded-[20px] border border-border bg-surface">
          <RowSkeletons rows={3} />
        </div>
      ) : data.items.length === 0 ? (
        <div className="rounded-[20px] border border-border bg-surface">
          <EmptyState title={statusOf(status).empty} />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {data.items.map((report) => (
            <ReportCard key={report.id} report={report} openHref={hrefWith({ report: report.id })} />
          ))}
          {data.totalPages > 1 && (
            <div className="overflow-hidden rounded-[20px] border border-border bg-surface">
              <Pagination
                page={data.page}
                pageSize={data.pageSize}
                total={data.total}
                totalPages={data.totalPages}
                updating={isFetching}
                onPage={(next) => go({ page: next > 1 ? String(next) : null })}
              />
            </div>
          )}
        </div>
      )}
      <ReportDialog id={openId} onClose={() => go({ report: null })} />
    </>
  );
}

function ReportCard({ report, openHref }: { report: SermonReport; openHref: string }) {
  return (
    <article className="flex flex-col gap-4 rounded-[20px] border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <ReportStatusBadge status={report.status} />
        <span className="text-sm font-medium text-foreground">{reasonLabel(report)}</span>
        <span className="text-sm text-muted">· {formatAgo(report.createdAt)}</span>
      </div>
      <div className="min-w-0">
        <h2 className="truncate text-lg font-semibold text-foreground">{report.sermon?.title ?? "A deleted sermon"}</h2>
        <Reporter report={report} className="text-sm text-muted" />
      </div>
      <blockquote className="line-clamp-4 rounded-xl border-l-4 border-gray-200 bg-gray-25 px-4 py-3 text-[0.9375rem] whitespace-pre-line text-gray-700">
        {report.details ? `“${report.details}”` : <span className="text-muted">No details given.</span>}
      </blockquote>
      <div className="flex flex-wrap gap-2.5">
        <Link href={openHref} scroll={false} className={smallButton}>
          View report
        </Link>
        {report.sermon && (
          <Link href={ADMIN_ROUTES.sermon(report.sermon.id)} className={smallButton}>
            Open sermon
          </Link>
        )}
        <StatusActions report={report} />
      </div>
    </article>
  );
}

function Reporter({ report, className }: { report: SermonReport; className?: string }) {
  const { reporter } = report;
  if (!reporter) return <p className={className}>From a listener</p>;
  return (
    <p className={className}>
      From {reporter.name || "a listener"}
      {reporter.email && (
        <>
          {" · "}
          <a href={`mailto:${reporter.email}`} className="underline underline-offset-2">
            {reporter.email}
          </a>
        </>
      )}
    </p>
  );
}

// What can be done next from each status. Any status can be set; these are the likely ones.
const NEXT: Record<ReportStatus, { status: ReportStatus; label: string; done: string }[]> = {
  pending: [
    { status: "under_review", label: "Start review", done: "Moved to Under review" },
    { status: "resolved", label: "Mark resolved", done: "Marked resolved" },
    { status: "dismissed", label: "Dismiss", done: "Dismissed" },
  ],
  under_review: [
    { status: "resolved", label: "Mark resolved", done: "Marked resolved" },
    { status: "dismissed", label: "Dismiss", done: "Dismissed" },
    { status: "pending", label: "Back to pending", done: "Moved back to Pending" },
  ],
  resolved: [{ status: "pending", label: "Reopen", done: "Reopened" }],
  dismissed: [{ status: "pending", label: "Reopen", done: "Reopened" }],
};

function StatusActions({ report }: { report: SermonReport }) {
  const [setStatus, { isLoading }] = useSetReportStatusMutation();

  const change = async (status: ReportStatus, done: string) => {
    try {
      await setStatus({ id: report.id, status }).unwrap();
      toast.success(done);
    } catch (failure) {
      toast.error(adminErrorMessage(failure));
    }
  };

  return NEXT[report.status].map(({ status, label, done }) => (
    <button key={status} type="button" className={smallButton} disabled={isLoading} onClick={() => void change(status, done)}>
      {label}
    </button>
  ));
}

// One report in full, fetched fresh (GET /admin/sermon-reports/:id), with its status actions and Delete.
function ReportDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data: report, error, isFetching, refetch } = useGetReportQuery(id ?? "", { skip: !id });
  const shown = report && report.id === id ? report : undefined;
  const [deleteReport, { isLoading: deleting }] = useDeleteReportMutation();
  // Which report Delete was pressed for, so the question goes away when another one opens.
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const confirming = Boolean(shown) && confirmingId === shown?.id;

  const remove = async () => {
    if (!shown) return;
    try {
      await deleteReport(shown.id).unwrap();
      toast.success("Report deleted");
      setConfirmingId(null);
      onClose();
    } catch (failure) {
      toast.error(adminErrorMessage(failure, "Couldn't delete it. Try again."));
    }
  };

  return (
    <Dialog
      open={Boolean(id)}
      onOpenChange={(open) => !open && !deleting && onClose()}
      title={confirming ? "Delete this report?" : shown ? reasonLabel(shown) : "Report"}
      description={shown?.sermon?.title ? `About “${shown.sermon.title}”` : undefined}
      wide
      footer={
        confirming ? (
          <>
            <button type="button" className={secondaryButton} disabled={deleting} onClick={() => setConfirmingId(null)}>
              Cancel
            </button>
            <button type="button" className={dangerSolidButton} disabled={deleting} onClick={() => void remove()}>
              {deleting ? "Deleting…" : "Delete report"}
            </button>
          </>
        ) : (
          <>
            {shown && (
              <>
                <button type="button" className={`${dangerButton} sm:mr-auto`} onClick={() => setConfirmingId(shown.id)}>
                  Delete
                </button>
                <StatusActions report={shown} />
              </>
            )}
            <button type="button" className={secondaryButton} onClick={onClose}>
              Close
            </button>
          </>
        )
      }
    >
      {confirming ? (
        <p className="pb-2 text-[0.9375rem] text-gray-700">
          It leaves the Reports list for good, whatever its status. {shown?.reporter?.name || "The listener"} still
          can&rsquo;t send another report about this sermon. To keep a record of it instead, dismiss it.
        </p>
      ) : error ? (
        <ErrorPanel error={error} onRetry={() => void refetch()} className="mb-2" />
      ) : !shown ? (
        <p className="pb-2 text-sm text-muted">{isFetching ? "Loading…" : ""}</p>
      ) : (
        <div className="flex flex-col gap-5 pb-2">
          <dl className="grid grid-cols-1 gap-4 xsm:grid-cols-2">
            <Fact label="Status">
              <ReportStatusBadge status={shown.status} />
            </Fact>
            <Fact label="Sent">{formatDateTime(shown.createdAt)}</Fact>
            <Fact label="From">
              {shown.reporter?.name || "A listener"}
              {shown.reporter?.email && (
                <a href={`mailto:${shown.reporter.email}`} className="block truncate text-sm text-muted underline underline-offset-2">
                  {shown.reporter.email}
                </a>
              )}
            </Fact>
            <Fact label="Last changed">{formatDateTime(shown.updatedAt)}</Fact>
          </dl>
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-muted">What they said</p>
            <p className="rounded-xl border-l-4 border-gray-200 bg-gray-25 px-4 py-3 text-[0.9375rem] whitespace-pre-line text-gray-700">
              {shown.details || <span className="text-muted">No details given.</span>}
            </p>
          </div>
          {shown.sermon && (
            <Link href={ADMIN_ROUTES.sermon(shown.sermon.id)} className={`${textLink} self-start text-sm`}>
              Open the sermon
            </Link>
          )}
        </div>
      )}
    </Dialog>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-xs font-medium uppercase tracking-[0.08em] text-muted">{label}</dt>
      <dd className="text-[0.9375rem] text-foreground">{children}</dd>
    </div>
  );
}
