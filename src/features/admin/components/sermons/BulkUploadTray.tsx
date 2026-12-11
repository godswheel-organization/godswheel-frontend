"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, ChevronUp, CircleAlert, FileAudio, LoaderCircle, Maximize2, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { plural } from "../../lib/format";
import { ADMIN_ROUTES } from "../../lib/routes";
import { iconButton, textLink } from "../ui/styles";
import { UploadProgress } from "./BulkUploadDialog";
import { batchProgress, isPending, useBulkUpload, type Row } from "./BulkUploadProvider";

// The bulk upload, minimized: a small panel in the corner that follows the admin from page to page while the batch
// uploads. It shows each file's progress, and opens the full dialog again.
export default function BulkUploadTray() {
  const { view, rows, running, finished, open, discard, start } = useBulkUpload();
  const [collapsed, setCollapsed] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const visible = view === "minimized" && rows.length > 0;

  // Toasts sit above the panel rather than under it (AdminProviders' Toaster reads this).
  useEffect(() => {
    const element = panel.current;
    if (!visible || !element) return;
    const root = document.documentElement;
    const place = () => root.style.setProperty("--admin-toast-bottom", `${element.offsetHeight + 28}px`);
    place();
    const observer = new ResizeObserver(place);
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--admin-toast-bottom");
    };
  }, [visible]);

  if (!visible) return null;

  const total = rows.length;
  const done = rows.filter((row) => row.state === "done").length;
  const failed = rows.filter((row) => row.state === "failed").length;
  const progress = batchProgress(rows);
  const title = running
    ? `Uploading ${Math.min(done + failed + 1, total)} of ${total}`
    : finished
      ? failed
        ? `${failed} of ${plural(total, "file")} couldn't be added`
        : `${plural(done, "draft")} uploaded`
      : `${plural(rows.filter(isPending).length, "file")} ready to upload`;
  const subtitle = running ? `${Math.round(progress * 100)}% · keep this tab open` : finished ? null : "Open it to finish the details";

  return (
    <section
      ref={panel}
      aria-label="Bulk upload"
      className="fixed bottom-4 right-4 z-40 flex w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-theme-xl motion-safe:animate-fade-in"
    >
      <div className="flex items-center gap-3 px-4 py-3">
        <span className="shrink-0">
          {running ? (
            <LoaderCircle className="size-5 animate-spin text-brand-500" aria-hidden />
          ) : finished && failed ? (
            <CircleAlert className="size-5 text-error-600" aria-hidden />
          ) : finished ? (
            <CheckCircle2 className="size-5 text-success-600" aria-hidden />
          ) : (
            <FileAudio className="size-5 text-gray-400" aria-hidden />
          )}
        </span>
        <div className="flex min-w-0 flex-1 flex-col" aria-live="polite">
          <span className="truncate text-sm font-semibold text-foreground">{title}</span>
          {subtitle && <span className="truncate text-xs text-muted">{subtitle}</span>}
        </div>
        <div className="-mr-1.5 flex shrink-0 items-center">
          <button
            type="button"
            className={cn(iconButton, "size-8")}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Show the files" : "Hide the files"}
            title={collapsed ? "Show the files" : "Hide the files"}
            onClick={() => setCollapsed((current) => !current)}
          >
            {collapsed ? <ChevronUp className="size-4.5" aria-hidden /> : <ChevronDown className="size-4.5" aria-hidden />}
          </button>
          <button type="button" className={cn(iconButton, "size-8")} aria-label="Open the bulk upload" title="Open" onClick={open}>
            <Maximize2 className="size-4" aria-hidden />
          </button>
          {finished && (
            <button type="button" className={cn(iconButton, "size-8")} aria-label="Close" title="Close" onClick={discard}>
              <X className="size-4.5" aria-hidden />
            </button>
          )}
        </div>
      </div>

      {(running || finished) && (
        <div
          role="progressbar"
          aria-label="Whole batch"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          className="h-1 bg-gray-100"
        >
          <div className={cn("h-full transition-[width] duration-300 ease-out", finished && failed ? "bg-error-500" : "bg-brand-500")} style={{ width: `${progress * 100}%` }} />
        </div>
      )}

      {!collapsed && (
        <ul className="max-h-64 divide-y divide-border overflow-y-auto border-t border-border">
          {rows.map((row) => (
            <TrayRow key={row.id} row={row} />
          ))}
        </ul>
      )}

      {finished && (
        <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-sm">
          {failed > 0 ? (
            <button type="button" className={textLink} onClick={() => void start()}>
              Retry {plural(failed, "file")}
            </button>
          ) : (
            <span />
          )}
          {done > 0 && (
            <Link href={ADMIN_ROUTES.sermonsWith({ status: "draft" })} className={textLink} onClick={discard}>
              Review the drafts
            </Link>
          )}
        </div>
      )}
    </section>
  );
}

function TrayRow({ row }: { row: Row }) {
  const status = row.state === "done" ? "Uploaded" : row.state === "failed" ? "Failed" : row.state === "saving" ? null : "Waiting";
  return (
    <li className="flex flex-col gap-0.5 px-4 py-2.5 text-sm">
      <span className="flex items-center gap-2.5">
        {row.state === "done" ? (
          <CheckCircle2 className="size-4 shrink-0 text-success-600" aria-hidden />
        ) : row.state === "failed" ? (
          <CircleAlert className="size-4 shrink-0 text-error-600" aria-hidden />
        ) : row.state === "saving" ? (
          <LoaderCircle className="size-4 shrink-0 animate-spin text-brand-500" aria-hidden />
        ) : (
          <FileAudio className="size-4 shrink-0 text-gray-400" aria-hidden />
        )}
        <span className="min-w-0 flex-1 truncate text-foreground">{row.title}</span>
        {status && <span className={cn("shrink-0 text-xs", row.state === "failed" ? "text-error-600" : "text-muted")}>{status}</span>}
      </span>
      {row.state === "saving" && <UploadProgress progress={row.progress ?? 0} label={row.title} className="pl-6.5" />}
      {row.state === "failed" && row.error && <span className="pl-6.5 text-xs text-error-600">{row.error}</span>}
    </li>
  );
}
