import { REPORT_REASONS } from "@/features/reports/lib/reasons";
import type { ReportGroup, ReportStatus } from "@/features/admin/types";
import type { ReportReason } from "@/features/reports/types";
import { fail, field, ok, type MockContext, type MockRoute } from "../../http";
import { findSermon } from "../../sermonCatalog";
import { REPORTS_KEY } from "../reports";
import { adminContext, catalogueUnavailable } from "./context";
import { ids, logAction, saveAdminState, textField, type AdminState } from "./state";

// Reports listeners sent from a sermon's menu or "Contact us" (POST /reports, kept by the mock in REPORTS_KEY).

interface StoredReport {
  id: string;
  sermonId: string | null;
  reason: ReportReason;
  details: string;
  email: string | null;
  createdAt: string;
}

const STATUSES: ReportStatus[] = ["open", "resolved", "dismissed"];

async function sermonOf(state: AdminState, sermonId: string): Promise<ReportGroup["sermon"]> {
  const sermon = state.sermons.find((s) => s.id === sermonId);
  if (sermon) {
    const speakerName = state.speakers.find((s) => s.id === sermon.speakerId)?.name ?? null;
    return { id: sermon.id, title: sermon.title, speakerName, durationSeconds: sermon.durationSeconds };
  }
  // A sermon the admin catalogue doesn't have (the listener app's older mock catalogue).
  const known = await findSermon(sermonId);
  return known ? { id: known.id, title: known.title, speakerName: known.preacher, durationSeconds: known.durationSeconds ?? null } : null;
}

// Reports about the same sermon for the same reason, with the same status, become one group. General messages
// (no sermon) stay one each.
export async function reportGroups(context: MockContext, state: AdminState): Promise<ReportGroup[]> {
  const reports = (await context.store.get<StoredReport[]>(REPORTS_KEY)) ?? [];
  const groups = new Map<string, ReportGroup>();
  for (const report of [...reports].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const status = state.reportStatus[report.id] ?? "open";
    const key = `${status}:${report.sermonId ?? report.id}:${report.reason}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        id: key,
        reason: report.reason,
        status,
        sermon: report.sermonId ? await sermonOf(state, report.sermonId) : null,
        reports: [],
        firstAt: report.createdAt,
        lastAt: report.createdAt,
      };
      groups.set(key, group);
    }
    group.reports.push({ id: report.id, details: report.details, email: report.email, createdAt: report.createdAt });
    group.lastAt = report.createdAt;
  }
  return [...groups.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

export async function openReportGroups(context: MockContext, state: AdminState) {
  return (await reportGroups(context, state)).filter((group) => group.status === "open");
}

const reasonLabel = (reason: string) => REPORT_REASONS.find((r) => r.value === reason)?.label ?? reason;

export const adminReportRoutes: MockRoute[] = [
  {
    // ?status=open|resolved|dismissed. meta.counts: groups per status.
    method: "GET",
    path: "/admin/reports",
    admin: true,
    async handle({ query }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const status = (query.get("status") ?? "open") as ReportStatus;
      const groups = await reportGroups(context, ctx.state);
      const counts = Object.fromEntries(STATUSES.map((s) => [s, groups.filter((g) => g.status === s).length]));
      return ok({ data: groups.filter((g) => g.status === status), meta: { counts } });
    },
  },
  {
    // { reportIds, status }: resolves, dismisses or reopens those reports.
    method: "POST",
    path: "/admin/reports/status",
    admin: true,
    async handle({ body }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state, adminName } = ctx;
      const status = textField(body, "status") as ReportStatus;
      const reportIds = ids(field(body, "reportIds"));
      if (!STATUSES.includes(status) || reportIds.length === 0) return fail(400, "bad_request");
      const reports = ((await context.store.get<StoredReport[]>(REPORTS_KEY)) ?? []).filter((r) => reportIds.includes(r.id));
      if (reports.length === 0) return fail(404, "not_found");
      for (const report of reports) state.reportStatus[report.id] = status;

      const first = reports[0];
      const about = first.sermonId ? ((await sermonOf(state, first.sermonId))?.title ?? "A sermon") : "General message";
      const action = { open: "Reopened report", resolved: "Resolved report", dismissed: "Dismissed report" }[status];
      logAction(state, context, adminName, action, about, `${reasonLabel(first.reason)}${reports.length > 1 ? ` · ${reports.length} listeners` : ""}`);
      await saveAdminState(context.store, state);
      return ok({ data: { updated: reports.length } });
    },
  },
];
