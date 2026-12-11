"use client";

import type { ReactNode } from "react";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, BookOpen, ChevronRight, Flag, Pencil, Trash2 } from "lucide-react";
import { REPORT_REASONS } from "@/features/reports/lib/reasons";
import { cn } from "@/lib/utils/cn";
import Loader from "@/shared/ui/loaders/Loader";
import { useGetAdminCategoriesQuery, useGetAdminSermonQuery, useGetAdminSpeakersQuery, useGetReportsQuery, useSetSermonDurationMutation } from "../../api/adminApi";
import { formatAgo, formatClock, formatDate, formatDateTime, plural, scriptureLabel } from "../../lib/format";
import { ADMIN_ROUTES } from "../../lib/routes";
import type { AdminSermon } from "../../types";
import AudioCard from "../sermon-editor/AudioCard";
import DeleteSermonDialog from "../sermons/DeleteSermonDialog";
import { missingLabels } from "../sermons/SermonTable";
import { Card, CardHeader } from "../ui/Card";
import SermonStatusBadge from "../ui/StatusFor";
import { ErrorPanel } from "../ui/states";
import { dangerButton, primaryButton, smallButton, textLink } from "../ui/styles";
import Thumb from "../ui/Thumb";
import VerseText from "../ui/VerseText";

// A sermon as the admin sees it: everything it holds, what's missing, its listeners' open reports, and the way to
// edit or delete it. Read-only; changes happen in the editor.
export default function SermonView({ sermonId }: { sermonId: string }) {
  const { data: sermon, isLoading, error, refetch } = useGetAdminSermonQuery(sermonId);

  if (error) return <ErrorPanel error={error} onRetry={() => void refetch()} />;
  if (isLoading || !sermon) {
    return (
      <div className="flex justify-center py-24">
        <Loader label="Loading sermon" />
      </div>
    );
  }
  return <SermonDetails sermon={sermon} />;
}

function SermonDetails({ sermon }: { sermon: AdminSermon }) {
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { data: speakers = [] } = useGetAdminSpeakersQuery();
  const { data: categories = [] } = useGetAdminCategoriesQuery();
  const [setDuration] = useSetSermonDurationMutation();
  // A sermon uploaded without a length gets it from its recording, saved once.
  const savedLength = useRef(false);
  const saveLength = (seconds: number) => {
    if (savedLength.current || sermon.durationSeconds) return;
    savedLength.current = true;
    void setDuration({ id: sermon.id, seconds });
  };

  const speaker = speakers.find((s) => s.id === sermon.speakerId);
  const sermonCategories = sermon.categoryIds.map((id) => categories.find((c) => c.id === id)).filter((c) => c !== undefined);
  const missing = missingLabels(sermon);
  const placeholder = sermon.missing.includes("description") && Boolean(sermon.description);

  return (
    <>
      <nav aria-label="Breadcrumb" className="-mb-2 flex items-center gap-1.5 text-sm text-muted">
        <Link href={ADMIN_ROUTES.sermons} className="font-medium hover:text-foreground">
          Sermons
        </Link>
        <ChevronRight className="size-4 shrink-0" aria-hidden />
        <span aria-current="page" className="truncate text-foreground">
          {sermon.title}
        </span>
      </nav>

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[1.875rem]">{sermon.title}</h1>
          <SermonStatusBadge status={sermon.status} />
        </div>
        <Link href={ADMIN_ROUTES.editSermon(sermon.id)} className={primaryButton}>
          <Pencil className="size-4" aria-hidden />
          Edit sermon
        </Link>
      </header>

      {missing.length > 0 && (
        <div role="note" className="flex flex-wrap items-center gap-3 rounded-2xl border border-error-200 bg-error-25 px-5 py-4">
          <AlertTriangle className="size-5 shrink-0 text-error-600" aria-hidden />
          <p className="min-w-0 flex-1 text-sm text-error-700">
            <span className="font-semibold">Missing info:</span> {missing.join(" · ")}
          </p>
          <Link href={ADMIN_ROUTES.editSermon(sermon.id)} className={smallButton}>
            Fix it
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card aria-labelledby="details-title">
            <CardHeader title="Details" titleId="details-title" />
            <div className="flex flex-col gap-6 p-5 sm:flex-row sm:p-6">
              <Thumb id={sermon.id} src={sermon.thumbnailUrl} className="size-28 rounded-2xl sm:size-32" />
              <dl className="grid min-w-0 flex-1 grid-cols-1 gap-x-6 gap-y-4 xsm:grid-cols-2">
                <Fact label="Speaker">{speaker?.name ?? <Missing>No speaker</Missing>}</Fact>
                <Fact label="Length">{formatClock(sermon.durationSeconds)}</Fact>
                <Fact label="Language">{sermon.language}</Fact>
                <Fact label="Source">{sermon.source || <span className="text-muted">Not given</span>}</Fact>
                <Fact label="Categories" wide>
                  {sermonCategories.length ? (
                    <span className="flex flex-wrap gap-2">
                      {sermonCategories.map((category, index) => (
                        <span key={category.id} className="rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700">
                          {category.name}
                          {index === 0 && sermonCategories.length > 1 && <span className="font-normal text-brand-500"> · main</span>}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <Missing>No category: it doesn&rsquo;t show under any chip</Missing>
                  )}
                </Fact>
              </dl>
            </div>
          </Card>

          <Card aria-labelledby="description-title">
            <CardHeader title="Description" titleId="description-title" subtitle="Listeners read it before pressing play, and Search matches on it" />
            <div className="p-5 sm:p-6">
              {sermon.description ? (
                <p className="whitespace-pre-line leading-relaxed text-foreground">{sermon.description}</p>
              ) : (
                <Missing>Not written yet</Missing>
              )}
              {placeholder && <p className="mt-3 text-sm text-error-600">This is the catalogue&rsquo;s placeholder text: other sermons share it word for word.</p>}
            </div>
          </Card>

          <Card aria-labelledby="scripture-title">
            <CardHeader title="Scripture" titleId="scripture-title" subtitle={sermon.scriptures.length ? "King James Version" : undefined} />
            {sermon.scriptures.length ? (
              <ul>
                {sermon.scriptures.map((passage) => {
                  const label = scriptureLabel(passage);
                  return (
                    <li key={label} className="flex gap-3.5 border-b border-border px-5 py-4 last:border-b-0 sm:px-6">
                      <BookOpen className="mt-0.5 size-5 shrink-0 text-brand-500" strokeWidth={1.75} aria-hidden />
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground">{label}</p>
                        <p className="mt-1 line-clamp-4 font-serif text-[0.9375rem] leading-relaxed text-gray-700 italic">
                          <VerseText reference={label} quoted />
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-5 py-5 text-sm text-muted sm:px-6">No passages. Adding one lets listeners find the sermon from the Bible reader.</p>
            )}
          </Card>
        </div>

        <aside className="flex flex-col gap-6" aria-label="Recording and publishing">
          <AudioCard sermonId={sermon.id} hasAudio={sermon.hasAudio} fileName={sermon.audioFileName} durationSeconds={sermon.durationSeconds} onDuration={saveLength} />

          <Card aria-labelledby="publishing-title" className="flex flex-col gap-4 p-5">
            <h2 id="publishing-title" className="text-base font-semibold text-foreground">
              Publishing
            </h2>
            <dl className="flex flex-col gap-3 text-sm">
              <Row label="Status">
                <SermonStatusBadge status={sermon.status} />
              </Row>
              {sermon.status === "published" && <Row label="Published">{formatDate(sermon.publishedAt)}</Row>}
              {sermon.status === "scheduled" && <Row label="Goes live">{formatDateTime(sermon.publishedAt)}</Row>}
              {sermon.status === "draft" && <Row label="Visible to">Admins only</Row>}
              <Row label="Last edited">
                {formatAgo(sermon.updatedAt)}
                {sermon.updatedBy && <span className="text-muted"> by {sermon.updatedBy}</span>}
              </Row>
            </dl>
          </Card>

          <SermonReports sermonId={sermon.id} />

          <button type="button" className={cn(dangerButton, "self-start")} onClick={() => setConfirmDelete(true)}>
            <Trash2 className="size-4" aria-hidden />
            Delete this sermon
          </button>
        </aside>
      </div>

      <DeleteSermonDialog sermon={sermon} open={confirmDelete} onOpenChange={setConfirmDelete} onDeleted={() => router.replace(ADMIN_ROUTES.sermons)} />
    </>
  );
}

const reasonLabel = (reason: string | null) => REPORT_REASONS.find((r) => r.value === reason)?.label ?? "Report";

// Reports listeners sent about this sermon that are still open (pending or under review).
function SermonReports({ sermonId }: { sermonId: string }) {
  const { data } = useGetReportsQuery({ sermonId, pageSize: 100 });
  const open = (data?.items ?? []).filter((report) => report.status === "pending" || report.status === "under_review");
  const count = open.length;

  return (
    <Card aria-labelledby="reports-title" className="flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="reports-title" className="text-base font-semibold text-foreground">
          Reports
        </h2>
        {count > 0 && (
          <Link href={ADMIN_ROUTES.reportsWith({ sermon: sermonId })} className={cn(textLink, "text-sm")}>
            Open Reports
          </Link>
        )}
      </div>
      {!data ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : count === 0 ? (
        <p className="text-sm text-muted">No open reports from listeners.</p>
      ) : (
        <>
          <p className="text-sm text-muted">{plural(count, "open report")}</p>
          <ul className="flex flex-col gap-2.5">
            {open.map((report) => (
              <li key={report.id}>
                <Link
                  href={ADMIN_ROUTES.reportsWith({ sermon: sermonId, ...(report.status === "pending" ? {} : { status: report.status }), report: report.id })}
                  className="block rounded-xl border-l-[3px] border-error-300 bg-gray-50 px-3.5 py-2.5 transition hover:bg-gray-100"
                >
                  <p className="flex items-center gap-1.5 text-xs font-medium text-error-700">
                    <Flag className="size-3.5" aria-hidden />
                    {reasonLabel(report.reason)} · {formatAgo(report.createdAt)}
                    {report.status === "under_review" && " · under review"}
                  </p>
                  {report.details && <p className="mt-1 line-clamp-3 text-sm text-foreground">&ldquo;{report.details}&rdquo;</p>}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function Fact({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", wide && "xsm:col-span-2")}>
      <dt className="text-xs font-medium uppercase tracking-[0.08em] text-muted">{label}</dt>
      <dd className="text-[0.9375rem] text-foreground">{children}</dd>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right text-foreground">{children}</dd>
    </div>
  );
}

function Missing({ children }: { children: ReactNode }) {
  return <span className="text-error-600">{children}</span>;
}
