import { createApi, fetchBaseQuery, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError } from "@reduxjs/toolkit/query/react";
import { findBook } from "@/features/bible/lib/books";
import { apiBookName, apiScripture, isScriptureSearch } from "@/features/sermons/lib/bibleBooks";
import { API_BASE_URL } from "@/lib/api/auth/apiBase";
import { env } from "@/lib/env";
import { clearAdminSession, getAdminAccessToken, saveAdminSession } from "../lib/adminSession";
import { chapterLength } from "../lib/chapterLength";
import { readReportDescription } from "@/features/reports/lib/reasons";
import { audioContentType, UNKNOWN_LENGTH } from "../lib/files";
import { bumpLibraryVersion } from "../lib/libraryVersion";
import type {
  AdminCategory,
  AdminOverview,
  AdminScripture,
  AdminSermon,
  AdminSermonInput,
  AdminSermonPage,
  AdminSermonQuery,
  AdminSignInRequest,
  AdminSpeaker,
  AdminUser,
  BulkSermonAction,
  CategoryInput,
  Curation,
  CurationState,
  HistoryEntry,
  ListeningActivity,
  ListeningPeriod,
  Listener,
  ListenerPage,
  ListenerAction,
  ListenerStatus,
  MissingInfo,
  ReportFilter,
  ReportPage,
  ReportStatus,
  SermonReport,
  SermonStatus,
  SermonStatusFilter,
  SpeakerInput,
} from "../types";

type AdminBaseQuery = BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError>;

// The admin side's own requests, sent with the admin's token rather than a listener's.
const httpAdminQuery: AdminBaseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  prepareHeaders: (headers) => {
    const token = getAdminAccessToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return headers;
  },
});

// With the mock on (NEXT_PUBLIC_USE_MOCK_API), endpoints not yet integrated are answered in the browser
// (src/lib/api/mock/handlers/admin), starting from the live API's catalogue.
const mockAdminQuery: AdminBaseQuery = async (args, api, extraOptions) =>
  (await import("@/lib/api/mock/mockBaseQuery")).mockBaseQuery(args, api, extraOptions);

// Admin calls already integrated with the real GodsWheel API, as "METHOD /path"; ":name" stands for one path
// segment. They go to the API even while the mock answers the rest. Add each one here as it's wired up.
export const ADMIN_LIVE_ENDPOINTS = [
  "POST /admin/auth/login",
  "GET /admin/auth/me",
  "POST /admin/auth/logout",
  "GET /categories",
  "GET /categories/:id/sermon-count",
  "POST /admin/categories",
  "PATCH /admin/categories/:id",
  "DELETE /admin/categories/:id",
  "GET /speakers",
  // Only to count a speaker's sermons (with an admin token it counts drafts and scheduled ones too).
  "GET /sermons",
  "POST /admin/speakers",
  "PATCH /admin/speakers/:id",
  "DELETE /admin/speakers/:id",
  "GET /sermons/:id",
  "GET /sermons/:id/thumbnail",
  "POST /admin/sermons/uploads",
  "POST /admin/sermons/uploads/:id/audio",
  "POST /admin/sermons/uploads/:id/thumbnail",
  "POST /admin/sermons/uploads/:id/finalize",
  "PATCH /admin/sermons/:id",
  "DELETE /admin/sermons/bulk",
  "GET /admin/dashboard/overview",
  "GET /admin/dashboard/listening-activity",
  "GET /admin/sermon-reports",
  "GET /admin/sermon-reports/:id",
  "PATCH /admin/sermon-reports/:id",
  "DELETE /admin/sermon-reports/:id",
  "GET /admin/users",
  "GET /admin/users/:id",
  "POST /admin/users/:id/resend-verification",
  "POST /admin/users/:id/logout-all",
  "POST /admin/users/:id/deactivate",
  "POST /admin/users/:id/reactivate",
  "GET /admin/home-curation",
  "PUT /admin/home-curation/draft",
  "POST /admin/home-curation/publish",
  "POST /admin/home-curation/discard",
];

const ADMIN_LIVE_PATTERNS = ADMIN_LIVE_ENDPOINTS.map(
  (endpoint) => new RegExp(`^${endpoint.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/:[A-Za-z]+/g, "[^/]+")}$`)
);

const requestOf = (args: string | FetchArgs) => ({
  url: (typeof args === "string" ? args : args.url).split("?")[0],
  method: (typeof args === "string" ? "GET" : (args.method ?? "GET")).toUpperCase(),
});

export function isAdminLiveEndpoint(args: string | FetchArgs): boolean {
  const { url, method } = requestOf(args);
  return ADMIN_LIVE_PATTERNS.some((pattern) => pattern.test(`${method} ${url}`));
}

const rawAdminQuery: AdminBaseQuery = env.NEXT_PUBLIC_USE_MOCK_API
  ? (args, api, extraOptions) => (isAdminLiveEndpoint(args) ? httpAdminQuery : mockAdminQuery)(args, api, extraOptions)
  : httpAdminQuery;

const LIBRARY_CHANGE = /^\/admin\/(categories|speakers)(\/|$)/;

// A 401 means the admin session is over (signed out elsewhere, or revoked): forget it here, so AdminGuard sends the
// admin to sign in.
const adminBaseQuery: AdminBaseQuery = async (args, api, extraOptions) => {
  const result = await rawAdminQuery(args, api, extraOptions);
  const { url, method } = requestOf(args);
  // Before the refetches this change sets off, so the mock's screens already see the new categories and speakers.
  if (!result.error && method !== "GET" && LIBRARY_CHANGE.test(url)) bumpLibraryVersion();
  if (result.error?.status === 401 && url !== "/admin/auth/login") {
    clearAdminSession();
    // The session check re-runs and, with no session left, answers null. (It's the check itself: nothing to re-run.)
    if (url !== "/admin/auth/me") api.dispatch(adminApi.util.invalidateTags(["Session"]));
  }
  return result;
};

const TAGS = ["Session", "Sermons", "Library", "Curation", "Users", "Reports", "History"] as const;

// ---- The API's shapes ----

// GET /admin/dashboard/overview. A play counts once someone has listened for 30 seconds.
interface ApiDashboardOverview {
  published_sermons?: number;
  publishedSermons?: number;
  categories?: number;
  plays_this_week?: number;
  playsThisWeek?: number;
  new_listeners_this_week?: number;
  newListenersThisWeek?: number;
}

interface ApiListeningDay {
  date: string;
  plays?: number;
  minutes_listened?: number;
  minutesListened?: number;
  completion_rate?: number;
  completionRate?: number;
}

// GET /admin/dashboard/listening-activity.
interface ApiListeningActivity {
  period?: string;
  metrics?: {
    total_plays?: number;
    totalPlays?: number;
    total_minutes_listened?: number;
    totalMinutesListened?: number;
    completion_rate?: number;
    completionRate?: number;
  };
  daily_activity?: ApiListeningDay[];
  dailyActivity?: ApiListeningDay[];
}

// GET /admin/sermon-reports and /admin/sermon-reports/:id. The API camelizes its keys; snake_case is read too.
interface ApiSermonReport {
  id: string;
  description?: string | null;
  status?: string;
  inserted_at?: string;
  insertedAt?: string;
  updated_at?: string;
  updatedAt?: string;
  sermon?: { id: string; title?: string | null; slug?: string | null } | null;
  user?: { id: string; full_name?: string | null; fullName?: string | null; email?: string | null } | null;
}

// GET /admin/users and /admin/users/:id (camelCase, as the API sends it; snake_case is read too).
interface ApiListener {
  id: string;
  fullName?: string;
  full_name?: string;
  email: string;
  status?: string;
  emailVerified?: boolean;
  email_verified?: boolean;
  emailVerifiedAt?: string | null;
  email_verified_at?: string | null;
  deactivatedAt?: string | null;
  deactivated_at?: string | null;
  joinedAt?: string;
  joined_at?: string;
  lastActiveAt?: string | null;
  last_active_at?: string | null;
  lastSignedInAt?: string | null;
  last_signed_in_at?: string | null;
  savedSermons?: number;
  saved_sermons?: number;
  signedInDevices?: number;
  signed_in_devices?: number;
}

interface ApiListenerList {
  users: ApiListener[];
  counts?: Partial<Record<"all" | ListenerStatus, number>>;
  pagination?: { page?: number; pageSize?: number; page_size?: number; total?: number; totalPages?: number; total_pages?: number };
}

interface ApiPageMeta {
  page?: number;
  page_size?: number;
  pageSize?: number;
  limit?: number;
  total_entries?: number;
  totalEntries?: number;
  total_pages?: number;
  totalPages?: number;
}

// The docs give these in snake_case, but the API has answered camelCase elsewhere (the listener's sign-in, the
// category sermon count), so both are read.
interface ApiAdmin {
  id: string;
  email: string;
  full_name?: string;
  fullName?: string;
}

interface ApiAdminSession {
  access_token?: string;
  accessToken?: string;
  admin?: ApiAdmin;
  user?: ApiAdmin;
}

interface ApiCategory {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
}

interface ApiSpeaker {
  id: string;
  name: string;
  bio?: string | null;
  imageUrl?: string | null;
}

interface ApiPage<T> {
  data: T[];
  meta: { page: number; limit: number; hasNextPage: boolean; totalEntries: number; totalPages: number };
}

// The API answers camelCase (startVerse); its docs say start_verse, which is what it's sent.
interface ApiScripture {
  book: string;
  chapter: number;
  startVerse?: number | null;
  endVerse?: number | null;
  start_verse?: number | null;
  end_verse?: number | null;
}

// An item of GET /sermons, or (with the fields after thumbnailUrl) GET /sermons/{id}. With an admin token both
// include drafts and scheduled sermons.
interface ApiSermon {
  id: string;
  title: string;
  status: SermonStatus;
  speaker?: { id: string; name: string } | null;
  categories?: { id: string }[] | null;
  durationSeconds?: number | null;
  publishedAt?: string | null;
  thumbnailUrl?: string | null;
  description?: string | null;
  language?: string | null;
  source?: string | null;
  scriptures?: ApiScripture[] | null;
  audioUrl?: string | null;
  updatedAt?: string | null;
}

interface ApiScriptureInput {
  book: string;
  chapter: number;
  start_verse: number;
  end_verse: number;
}

const toAdminUser = (admin: ApiAdmin): AdminUser => ({ id: admin.id, fullName: admin.full_name ?? admin.fullName ?? "", email: admin.email, role: "admin" });

const toCategory = (category: ApiCategory, sermonCount = 0): AdminCategory => ({
  id: category.id,
  name: category.name,
  slug: category.slug,
  description: category.description?.trim() ?? "",
  sermonCount,
});

const toSpeaker = (speaker: ApiSpeaker, sermonCount = 0): AdminSpeaker => ({
  id: speaker.id,
  name: speaker.name,
  bio: speaker.bio?.trim() ?? "",
  imageUrl: speaker.imageUrl || null,
  sermonCount,
});

// A sermon as the admin screens hold it. The API keeps no file name or editor, and summaries carry no description,
// so a description only counts as missing on a full record.
function toAdminSermon(api: ApiSermon): AdminSermon {
  const categoryIds = (api.categories ?? []).map((category) => category.id);
  const description = api.description?.trim() ?? "";
  const missing: MissingInfo[] = [];
  if (categoryIds.length === 0) missing.push("category");
  if ("description" in api && !description) missing.push("description");
  return {
    id: api.id,
    title: api.title,
    speakerId: api.speaker?.id ?? null,
    categoryIds,
    durationSeconds: typeof api.durationSeconds === "number" && api.durationSeconds > 0 ? api.durationSeconds : null,
    thumbnailUrl: api.thumbnailUrl || null,
    description,
    language: api.language?.trim() || "English",
    source: api.source?.trim() ?? "",
    scriptures: (api.scriptures ?? []).map((scripture) => {
      const startVerse = scripture.startVerse ?? scripture.start_verse ?? undefined;
      const endVerse = scripture.endVerse ?? scripture.end_verse ?? startVerse;
      return { book: findBook(scripture.book)?.name ?? scripture.book, chapter: scripture.chapter, ...(startVerse && { startVerse, endVerse }) };
    }),
    audioFileName: null,
    // The API won't create a sermon without its recording.
    hasAudio: true,
    status: api.status,
    publishedAt: api.publishedAt ?? null,
    updatedAt: api.updatedAt ?? api.publishedAt ?? "",
    updatedBy: null,
    missing,
  };
}

type Failure = { error: FetchBaseQueryError };
const failure = (status: number, code: string, message: string): Failure => ({ error: { status, data: { error: { code, message } } } });

// Passages as the API takes them: a verse range always, so a whole chapter is sent as verse 1 to its last.
async function toApiScriptures(scriptures: AdminScripture[]): Promise<ApiScriptureInput[] | Failure> {
  const result: ApiScriptureInput[] = [];
  for (const scripture of scriptures) {
    const book = apiBookName(scripture.book);
    if (scripture.startVerse) {
      result.push({ book, chapter: scripture.chapter, start_verse: scripture.startVerse, end_verse: scripture.endVerse ?? scripture.startVerse });
      continue;
    }
    const last = await chapterLength(scripture.book, scripture.chapter);
    if (!last) return failure(422, "unknown_chapter", `Couldn't look up ${scripture.book} ${scripture.chapter}. Choose its verses instead.`);
    result.push({ book, chapter: scripture.chapter, start_verse: 1, end_verse: last });
  }
  return result;
}

// "2026-12-25" and "04:00 PM", in UTC, as an upload's schedule is given.
function utcSchedule(iso: string) {
  const date = new Date(iso);
  const hours = date.getUTCHours();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    scheduled_date: date.toISOString().slice(0, 10),
    scheduled_time: `${pad(hours % 12 || 12)}:${pad(date.getUTCMinutes())} ${hours < 12 ? "AM" : "PM"}`,
  };
}

const upload = (url: string, file: Blob, name: string): FetchArgs => {
  const form = new FormData();
  form.append("file", file, name);
  return { url, method: "POST", body: form };
};

type Fetch = (args: string | FetchArgs) => ReturnType<AdminBaseQuery>;

// Files go straight to the API, not through this app's /api/v1 forwarding (next.config.ts): Next.js passes on at most
// the first 10MB of a forwarded request's body (experimental.proxyClientMaxBodySize), so a longer recording reached
// the API cut short and the upload failed. The API accepts requests from this app's origin (its FRONTEND_URLS).
const DIRECT_API_URL = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/+$/, "");

// Sends a file with the admin's token, saying how much has gone up as it goes (fetch can't report that). Answers like
// the base query, so the caller handles it the same way.
export function uploadDirect(url: string, file: Blob, name: string, onProgress?: (fraction: number) => void): Promise<Result<unknown>> {
  return new Promise((resolve) => {
    const form = new FormData();
    form.append("file", file, name);
    const request = new XMLHttpRequest();
    request.open("POST", `${DIRECT_API_URL}${url}`);
    const token = getAdminAccessToken();
    if (token) request.setRequestHeader("Authorization", `Bearer ${token}`);
    request.upload.onprogress = (event) => {
      if (onProgress && event.lengthComputable && event.total > 0) onProgress(Math.min(1, event.loaded / event.total));
    };
    request.onload = () => {
      let data: unknown = request.responseText || null;
      try {
        data = request.responseText ? JSON.parse(request.responseText) : null;
      } catch {
        // Not JSON: passed on as text.
      }
      if (request.status >= 200 && request.status < 300) {
        onProgress?.(1);
        resolve({ data });
      } else resolve({ error: { status: request.status, data } });
    };
    request.onerror = () => resolve({ error: { status: "FETCH_ERROR", error: "Couldn't reach the server." } });
    request.send(form);
  });
}
type Result<T> = { data: T } | { error: FetchBaseQueryError };

const wholeSeconds = (seconds: number) => Math.max(1, Math.round(seconds));

// Every page of a paginated list (the API gives at most 100 a page).
async function allPages<T>(fetch: Fetch, url: string): Promise<Result<T[]>> {
  const items: T[] = [];
  for (let page = 1; page <= 20; page++) {
    const result = await fetch({ url, params: { page, limit: 100 } });
    if (result.error) return { error: result.error };
    const { data, meta } = result.data as ApiPage<T>;
    items.push(...data);
    if (!meta.hasNextPage) break;
  }
  return { data: items };
}

// Runs a lookup for every item, stopping at the first failure.
async function eachOf<T, R>(items: T[], lookup: (item: T) => Promise<Result<R>>): Promise<Result<R[]>> {
  const results = await Promise.all(items.map(lookup));
  const failed = results.find((result) => "error" in result);
  if (failed && "error" in failed) return { error: failed.error };
  return { data: results.map((result) => (result as { data: R }).data) };
}

const SERMON_PAGE_SIZE = 20;

const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);

// The docs don't say whether a completion rate is a fraction (0.42) or a percentage (42); read both, as 0 to 100.
const percent = (value: number | undefined) => {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, value <= 1 ? value * 100 : value));
};

const REPORT_STATUSES: ReportStatus[] = ["pending", "under_review", "resolved", "dismissed"];
const REPORT_PAGE_SIZE = 20;
// Every list or count of reports (the Reports screen, the sidebar badge, the dashboard, a sermon's page). One report
// has its own tag, { type: "Reports", id }, so a change to it can refresh the lists without fetching it again.
const REPORT_LISTS = { type: "Reports", id: "LIST" } as const;

export function toSermonReport(api: ApiSermonReport): SermonReport {
  const { reason, details } = readReportDescription(api.description ?? "");
  const status = REPORT_STATUSES.find((known) => known === api.status) ?? "pending";
  const createdAt = api.insertedAt ?? api.inserted_at ?? "";
  return {
    id: api.id,
    status,
    reason,
    details,
    createdAt,
    updatedAt: api.updatedAt ?? api.updated_at ?? createdAt,
    sermon: api.sermon ? { id: api.sermon.id, title: api.sermon.title || "Untitled sermon", slug: api.sermon.slug ?? null } : null,
    reporter: api.user ? { id: api.user.id, name: api.user.fullName ?? api.user.full_name ?? null, email: api.user.email ?? null } : null,
  };
}

function toReportPage(data: ApiSermonReport[], meta: ApiPageMeta | undefined, asked: number): ReportPage {
  const pageSize = meta?.pageSize ?? meta?.page_size ?? meta?.limit ?? asked;
  const total = meta?.totalEntries ?? meta?.total_entries ?? data.length;
  return {
    items: data.map(toSermonReport),
    page: meta?.page ?? 1,
    pageSize,
    total,
    totalPages: meta?.totalPages ?? meta?.total_pages ?? Math.ceil(total / Math.max(1, pageSize)),
  };
}

const LISTENER_STATUSES: ListenerStatus[] = ["verified", "unverified", "deactivated"];
const LISTENER_PAGE_SIZE = 10;

export function toListener(api: ApiListener): Listener {
  const deactivatedAt = api.deactivatedAt ?? api.deactivated_at ?? null;
  const verified = api.emailVerified ?? api.email_verified ?? false;
  const status = LISTENER_STATUSES.find((known) => known === api.status) ?? (deactivatedAt ? "deactivated" : verified ? "verified" : "unverified");
  return {
    id: api.id,
    fullName: api.fullName ?? api.full_name ?? "",
    email: api.email,
    status,
    joinedAt: api.joinedAt ?? api.joined_at ?? "",
    emailVerifiedAt: api.emailVerifiedAt ?? api.email_verified_at ?? null,
    deactivatedAt,
    lastActiveAt: api.lastActiveAt ?? api.last_active_at ?? null,
    lastSignedInAt: api.lastSignedInAt ?? api.last_signed_in_at ?? null,
    savedCount: api.savedSermons ?? api.saved_sermons ?? 0,
    deviceCount: api.signedInDevices ?? api.signed_in_devices ?? 0,
  };
}

const LISTENER_ACTION_PATH: Record<ListenerAction, string> = {
  resend_verification: "resend-verification",
  sign_out_everywhere: "logout-all",
  deactivate: "deactivate",
  reactivate: "reactivate",
};

// ---- Home and curation (GET/PUT /admin/home-curation) ----

interface ApiCuratedSermon {
  id: string;
  title?: string | null;
  durationSeconds?: number | null;
  duration_seconds?: number | null;
  thumbnailUrl?: string | null;
  thumbnail_url?: string | null;
  speaker?: { name?: string | null } | null;
}

interface ApiCurationConfig {
  leadSermon?: { mode?: string; sermonId?: string | null; sermon_id?: string | null; showUntil?: string | null; show_until?: string | null; sermon?: ApiCuratedSermon | null };
  lead_sermon?: ApiCurationConfig["leadSermon"];
  listeningPicks?: { sermonId?: string; sermon_id?: string; sermon?: ApiCuratedSermon | null }[];
  listening_picks?: ApiCurationConfig["listeningPicks"];
  verses?: { date: string; reference: string; translation?: string | null; text?: string | null }[];
}

export interface ApiCurationState {
  draft: ApiCurationConfig;
  published: ApiCurationConfig;
  hasUnpublishedChanges?: boolean;
  has_unpublished_changes?: boolean;
  publishedAt?: string | null;
  published_at?: string | null;
  lockVersion?: number;
  lock_version?: number;
}

function toCurationConfig(api: ApiCurationConfig, sermons: CurationState["sermons"]): Curation {
  const lead = api.leadSermon ?? api.lead_sermon ?? {};
  const remember = (sermon: ApiCuratedSermon | null | undefined) => {
    if (!sermon?.id) return;
    sermons[sermon.id] = {
      id: sermon.id,
      title: sermon.title ?? "Untitled sermon",
      speakerName: sermon.speaker?.name ?? null,
      durationSeconds: sermon.durationSeconds ?? sermon.duration_seconds ?? null,
      thumbnailUrl: sermon.thumbnailUrl ?? sermon.thumbnail_url ?? null,
    };
  };
  remember(lead.sermon);
  const picks = (api.listeningPicks ?? api.listening_picks ?? []).map((pick) => {
    remember(pick.sermon);
    return pick.sermonId ?? pick.sermon_id ?? "";
  });
  const mode = lead.mode === "pick_one" ? "pick" : "newest";
  return {
    lead: { mode, sermonId: mode === "pick" ? (lead.sermonId ?? lead.sermon_id ?? null) : null, until: mode === "pick" ? (lead.showUntil ?? lead.show_until ?? null) : null },
    picks: picks.filter(Boolean),
    verses: (api.verses ?? []).map(({ date, reference, translation, text }) => ({ date, reference, translation: translation ?? "KJV", text: text ?? "" })),
  };
}

export function toCurationState(api: ApiCurationState): CurationState {
  const sermons: CurationState["sermons"] = {};
  return {
    published: toCurationConfig(api.published, sermons),
    // Second, so the draft's description of a sermon wins.
    draft: toCurationConfig(api.draft, sermons),
    hasUnpublishedChanges: api.hasUnpublishedChanges ?? api.has_unpublished_changes ?? false,
    publishedAt: api.publishedAt ?? api.published_at ?? null,
    lockVersion: api.lockVersion ?? api.lock_version ?? 1,
    sermons,
  };
}

// The draft as PUT /admin/home-curation/draft takes it. The API numbers the picks itself.
export function apiCurationConfig(curation: Curation) {
  const pick = curation.lead.mode === "pick";
  return {
    lead_sermon: { mode: pick ? "pick_one" : "newest", sermon_id: pick ? curation.lead.sermonId : null, show_until: pick ? curation.lead.until : null },
    listening_picks: curation.picks.map((sermon_id) => ({ sermon_id })),
    verses: curation.verses.map(({ date, reference, translation, text }) => ({ date, reference, translation, text })),
  };
}

const lockVersionOf = (result: { data?: unknown }) => {
  const data = (result.data as { data?: { lockVersion?: number; lock_version?: number } } | undefined)?.data;
  return data?.lockVersion ?? data?.lock_version;
};

const totalOf = (result: { data?: unknown }) => {
  const meta = (result.data as { meta?: ApiPageMeta } | undefined)?.meta;
  return meta?.totalEntries ?? meta?.total_entries ?? 0;
};

export function toListeningActivity(api: ApiListeningActivity, asked: ListeningPeriod): ListeningActivity {
  const metrics = api.metrics ?? {};
  return {
    period: api.period === "this_week" || api.period === "last_30_days" ? api.period : asked,
    totalPlays: metrics.total_plays ?? metrics.totalPlays ?? 0,
    minutesListened: metrics.total_minutes_listened ?? metrics.totalMinutesListened ?? 0,
    completionRate: percent(metrics.completion_rate ?? metrics.completionRate),
    days: (api.daily_activity ?? api.dailyActivity ?? [])
      .map((day) => ({
        date: day.date,
        plays: day.plays ?? 0,
        minutesListened: day.minutes_listened ?? day.minutesListened ?? 0,
        completionRate: percent(day.completion_rate ?? day.completionRate),
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

// GET /sermons's filters for the admin list. The API searches titles and descriptions; a passage typed in the box
// ("Romans 8") goes to its scripture filter instead.
function sermonFilters({ q, speakerId, categoryId }: Pick<AdminSermonQuery, "q" | "speakerId" | "categoryId">) {
  const typed = q?.trim();
  return {
    ...(typed && (isScriptureSearch(typed) ? { scripture: apiScripture(typed) } : { search: typed })),
    ...(speakerId && { speaker_id: speakerId }),
    ...(categoryId && { category_id: categoryId }),
  };
}

const COUNTED: Exclude<SermonStatusFilter, "missing">[] = ["all", "published", "draft", "scheduled"];

// How many sermons each status tab would show, ignoring the other filters (a one-row page of each).
async function statusCounts(fetch: Fetch): Promise<Result<Record<SermonStatusFilter, number>>> {
  const totals = await eachOf(COUNTED, async (status): Promise<Result<number>> => {
    const result = await fetch({ url: "/sermons", params: { page: 1, limit: 1, ...(status !== "all" && { status }) } });
    if (result.error) return { error: result.error };
    return { data: (result.data as ApiPage<unknown>).meta.totalEntries };
  });
  if ("error" in totals) return totals;
  return { data: { ...(Object.fromEntries(COUNTED.map((status, index) => [status, totals.data[index]])) as Record<SermonStatusFilter, number>), missing: 0 } };
}

export interface SermonUpload {
  input: AdminSermonInput;
  audio: File;
  // The cropped artwork, if any.
  thumbnail?: Blob | null;
  // How much of the recording has gone up, 0 to 1, as it goes.
  onProgress?: (fraction: number) => void;
}

// Everything an admin change could alter, refreshed after each one (the dashboard counts and History included).
// Reports no admin has looked at yet: how many, and when the oldest was sent (the last of the newest-first list).
// The dashboard still shows without them, as none.
async function oldestPending(fetch: Fetch): Promise<AdminOverview["attention"]["pendingReports"]> {
  const first = await fetch({ url: "/admin/sermon-reports", params: { status: "pending", page_size: 1 } });
  if (first.error) return { count: 0, oldestAt: null };
  const count = totalOf(first);
  if (count === 0) return { count, oldestAt: null };
  const last = count === 1 ? first : await fetch({ url: "/admin/sermon-reports", params: { status: "pending", page_size: 1, page: count } });
  const oldest = last.error ? undefined : (last.data as { data?: ApiSermonReport[] }).data?.[0];
  return { count, oldestAt: oldest ? toSermonReport(oldest).createdAt || null : null };
}

const CHANGED = ["Sermons", "Library", "History"] as const;

export const adminApi = createApi({
  reducerPath: "adminApi",
  baseQuery: adminBaseQuery,
  tagTypes: TAGS,
  endpoints: (builder) => ({
    // ---- Session ----
    adminSignIn: builder.mutation<AdminUser, AdminSignInRequest>({
      async queryFn(body, _api, _extraOptions, fetch) {
        const result = await fetch({ url: "/admin/auth/login", method: "POST", body });
        if (result.error) return { error: result.error };
        const session = (result.data as { data?: ApiAdminSession } | null)?.data;
        const token = session?.access_token ?? session?.accessToken;
        const apiAdmin = session?.admin ?? session?.user;
        // Without these nothing could be saved, and the admin would be left on the sign-in page with no reason given.
        if (!token || !apiAdmin?.id) {
          return {
            error: {
              status: 502,
              data: { error: { code: "unexpected_session", message: "The server accepted the sign-in but didn't send a session back. Try again, or tell the API team." } },
            },
          };
        }
        saveAdminSession(token, toAdminUser(apiAdmin));
        // Checked straight away, as every admin page will: if the API won't take this token for the admin side, the
        // reason shows here rather than the admin being sent back to this form without one.
        const check = await fetch("/admin/auth/me");
        if (check.error) {
          clearAdminSession();
          return { error: check.error };
        }
        const data = (check.data as { data: ApiAdmin | { admin: ApiAdmin } }).data;
        const admin = toAdminUser("admin" in data ? data.admin : data);
        saveAdminSession(token, admin);
        return { data: admin };
      },
      invalidatesTags: ["Session"],
    }),
    // Who's signed in, or null with no saved session (no call made).
    getAdminSession: builder.query<AdminUser | null, void>({
      async queryFn(_arg, _api, _extraOptions, fetch) {
        if (!getAdminAccessToken()) return { data: null };
        const result = await fetch("/admin/auth/me");
        // 403: the token is good but isn't an admin's (a listener's, say), so it can't be used here.
        if (result.error?.status === 401 || result.error?.status === 403) {
          clearAdminSession();
          return { data: null };
        }
        if (result.error) return { error: result.error };
        const data = (result.data as { data: ApiAdmin | { admin: ApiAdmin } }).data;
        return { data: toAdminUser("admin" in data ? data.admin : data) };
      },
      providesTags: ["Session"],
    }),
    adminSignOut: builder.mutation<null, void>({
      async queryFn(_arg, api, _extraOptions, fetch) {
        // Signing out always works here, even if the API can't be reached.
        await fetch({ url: "/admin/auth/logout", method: "POST" });
        clearAdminSession();
        // The rest of the cache is emptied by the caller once it has left the admin pages (resetApiState).
        api.dispatch(adminApi.util.upsertQueryData("getAdminSession", undefined, null));
        return { data: null };
      },
    }),

    // ---- Dashboard ----
    // The counts, plays and new listeners come from the API's dashboard overview; what needs attention is worked out
    // from the whole catalogue, plus the reports still pending. Summaries carry no description, so placeholder
    // descriptions aren't counted. If the stats or the reports fail, the rest of the dashboard still shows.
    getOverview: builder.query<AdminOverview, void>({
      async queryFn(_arg, _api, _extraOptions, fetch) {
        const [sermons, speakers, categories, stats] = await Promise.all([
          allPages<ApiSermon>(fetch, "/sermons"),
          allPages<ApiSpeaker>(fetch, "/speakers"),
          allPages<ApiCategory>(fetch, "/categories"),
          fetch("/admin/dashboard/overview"),
        ]);
        if ("error" in sermons) return sermons;
        if ("error" in speakers) return speakers;
        if ("error" in categories) return categories;
        const all = sermons.data.map(toAdminSermon);
        const published = all.filter((sermon) => sermon.status === "published").sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
        const noCategory = all.filter((sermon) => sermon.missing.includes("category"));
        const pendingReports = await oldestPending(fetch);
        const live: ApiDashboardOverview = stats.error ? {} : ((stats.data as { data?: ApiDashboardOverview }).data ?? {});
        return {
          data: {
            publishedCount: count(live.published_sermons ?? live.publishedSermons) ?? published.length,
            speakerCount: speakers.data.length,
            categoryCount: count(live.categories) ?? categories.data.length,
            playsThisWeek: count(live.plays_this_week ?? live.playsThisWeek),
            newListenersThisWeek: count(live.new_listeners_this_week ?? live.newListenersThisWeek),
            attention: {
              noCategory: { count: noCategory.length, examples: noCategory.slice(0, 3).map((sermon) => sermon.title) },
              placeholderDescriptions: { count: 0 },
              pendingReports,
            },
            recentlyPublished: published.slice(0, 3),
          },
        };
      },
      providesTags: ["Sermons", "Library", REPORT_LISTS],
    }),

    // Plays, minutes listened and completion rate, by day, for this week or the last 30 days.
    getListeningActivity: builder.query<ListeningActivity, ListeningPeriod>({
      query: (period) => ({ url: "/admin/dashboard/listening-activity", params: { period } }),
      transformResponse: (response: { data?: ApiListeningActivity }, _meta, period) => toListeningActivity(response.data ?? {}, period),
    }),

    // ---- Sermons ----
    // A page of sermons, drafts and scheduled ones included. "missing" (from the dashboard's links) is filtered here,
    // over the whole catalogue, since the API has no such filter.
    getAdminSermons: builder.query<AdminSermonPage, AdminSermonQuery & { pageSize?: number }>({
      async queryFn({ status = "all", missing, q, speakerId, categoryId, page = 1, pageSize = SERMON_PAGE_SIZE }, _api, _extraOptions, fetch) {
        const filters = sermonFilters({ q, speakerId, categoryId });
        const counts = await statusCounts(fetch);
        if ("error" in counts) return counts;
        if (status === "missing") {
          const everything = await allPages<ApiSermon>((args) => fetch({ ...(args as FetchArgs), params: { ...(args as FetchArgs).params, ...filters } }), "/sermons");
          if ("error" in everything) return everything;
          const matching = everything.data.map(toAdminSermon).filter((sermon) => (missing ? sermon.missing.includes(missing) : sermon.missing.length > 0));
          const totalPages = Math.max(1, Math.ceil(matching.length / pageSize));
          return {
            data: {
              items: matching.slice((page - 1) * pageSize, page * pageSize),
              page,
              pageSize,
              total: matching.length,
              totalPages,
              counts: { ...counts.data, missing: matching.length },
            },
          };
        }
        const result = await fetch({ url: "/sermons", params: { page, limit: pageSize, sort: "newest", ...(status !== "all" && { status }), ...filters } });
        if (result.error) return { error: result.error };
        const { data, meta } = result.data as ApiPage<ApiSermon>;
        return {
          data: { items: data.map(toAdminSermon), page: meta.page, pageSize: meta.limit, total: meta.totalEntries, totalPages: Math.max(1, meta.totalPages), counts: counts.data },
        };
      },
      providesTags: ["Sermons"],
    }),
    getAdminSermon: builder.query<AdminSermon, string>({
      async queryFn(id, _api, _extraOptions, fetch) {
        const result = await fetch(`/sermons/${encodeURIComponent(id)}`);
        if (result.error) return { error: result.error };
        const sermon = toAdminSermon((result.data as { data: ApiSermon }).data);
        // An uploaded thumbnail may be a storage key rather than an address: ask for one the browser can show.
        if (sermon.thumbnailUrl && !/^(https?:|data:)/i.test(sermon.thumbnailUrl)) {
          const thumbnail = await fetch(`/sermons/${encodeURIComponent(id)}/thumbnail`);
          const url = (thumbnail.data as { data?: { url?: string } } | undefined)?.data?.url;
          sermon.thumbnailUrl = url ?? null;
        }
        return { data: sermon };
      },
      providesTags: ["Sermons"],
    }),
    // Uploads a new sermon: declares it (with the recording's length, which the API doesn't work out itself), sends
    // the recording (and artwork), then finalizes. The API creates the sermon in the background, so it reaches the
    // list a few seconds later. The bulk upload sends each sermon through here too.
    createSermon: builder.mutation<{ uploadId: string }, SermonUpload>({
      async queryFn({ input, audio, thumbnail, onProgress }, api, _extraOptions, fetch) {
        const contentType = audioContentType(audio);
        if (!contentType) return failure(422, "unsupported_audio", "Use an MP3, M4A or WAV file.");
        // The API needs the recording's length (whole seconds, at least 1), so nothing goes up without one.
        if (!input.durationSeconds || input.durationSeconds <= 0) return failure(422, "unknown_length", UNKNOWN_LENGTH);
        const scriptures = await toApiScriptures(input.scriptures);
        if ("error" in scriptures) return scriptures;
        const thumbnailType = thumbnail ? thumbnail.type || "image/jpeg" : null;
        const thumbnailName = `thumbnail.${thumbnailType === "image/png" ? "png" : thumbnailType === "image/webp" ? "webp" : "jpg"}`;
        const declared = await fetch({
          url: "/admin/sermons/uploads",
          method: "POST",
          body: {
            // Categories belong to the sermon itself; only the language and speaker are shared metadata.
            metadata: { language: input.language, speaker: input.speakerId },
            sermon: {
              title: input.title,
              description: input.description,
              categories: input.categoryIds,
              ...(input.source && { source: input.source }),
              publication: input.status,
              ...(input.status === "scheduled" && input.publishedAt && utcSchedule(input.publishedAt)),
              scriptures,
              audio: { filename: audio.name, content_type: contentType, size: audio.size, duration: wholeSeconds(input.durationSeconds) },
              ...(thumbnail && { thumbnail: { filename: thumbnailName, content_type: thumbnailType, size: thumbnail.size } }),
            },
          },
        });
        if (declared.error) return { error: declared.error };
        const data = (declared.data as { data?: { upload_id?: string; uploadId?: string; id?: string } } | null)?.data;
        const uploadId = data?.upload_id ?? data?.uploadId ?? data?.id;
        if (!uploadId) return failure(502, "unexpected_upload", "The server accepted the sermon but didn't say where to send the recording. Tell the API team.");
        const base = `/admin/sermons/uploads/${encodeURIComponent(uploadId)}`;
        // In the browser, straight to the API (see uploadDirect); elsewhere (tests), through the base query. Each file
        // carries the type it was declared with: the API turns down a file whose type differs (a browser may call an
        // .m4a "audio/x-m4a", or a .wav "audio/x-wav").
        const sendFile = async (url: string, file: Blob, name: string, type: string, progress?: (fraction: number) => void) => {
          const typed = file.type === type ? file : new Blob([file], { type });
          const sent = typeof XMLHttpRequest !== "undefined" ? await uploadDirect(url, typed, name, progress) : await fetch(upload(url, typed, name));
          // Sent outside the base query, so its signed-out handling is done here.
          if ("error" in sent && sent.error?.status === 401) {
            clearAdminSession();
            api.dispatch(adminApi.util.invalidateTags(["Session"]));
          }
          return sent;
        };
        const sentAudio = await sendFile(`${base}/audio`, audio, audio.name, contentType, onProgress);
        if ("error" in sentAudio && sentAudio.error) return { error: sentAudio.error };
        if (thumbnail) {
          const sentThumbnail = await sendFile(`${base}/thumbnail`, thumbnail, thumbnailName, thumbnailType ?? "image/jpeg");
          if ("error" in sentThumbnail && sentThumbnail.error) return { error: sentThumbnail.error };
        }
        const finalized = await fetch({ url: `${base}/finalize`, method: "POST" });
        if (finalized.error) return { error: finalized.error };
        return { data: { uploadId } };
      },
      // Looks again once the API has had time to create it.
      async onQueryStarted(_upload, { dispatch, queryFulfilled }) {
        try {
          await queryFulfilled;
        } catch {
          return;
        }
        for (const delay of [4_000, 12_000]) setTimeout(() => dispatch(adminApi.util.invalidateTags(["Sermons", "Library"])), delay);
      },
      invalidatesTags: [...CHANGED],
    }),
    // Changes the details. The recording and artwork can't be replaced through the API yet. Categories and passages
    // are sent only when they differ from `before` (the API replaces them when sent, and has refused a sermon's own
    // category IDs on edit).
    updateSermon: builder.mutation<AdminSermon, { id: string; input: AdminSermonInput; before?: Pick<AdminSermonInput, "categoryIds" | "scriptures" | "durationSeconds"> }>({
      async queryFn({ id, input, before }, _api, _extraOptions, fetch) {
        const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
        const categoriesChanged = !before || !same(before.categoryIds, input.categoryIds);
        const scripturesChanged = !before || !same(before.scriptures, input.scriptures);
        const scriptures = scripturesChanged ? await toApiScriptures(input.scriptures) : [];
        if ("error" in scriptures) return scriptures;
        const result = await fetch({
          url: `/admin/sermons/${encodeURIComponent(id)}`,
          method: "PATCH",
          body: {
            title: input.title,
            description: input.description,
            source: input.source,
            language: input.language,
            ...(input.speakerId && { speaker_id: input.speakerId }),
            ...(categoriesChanged && { category_ids: input.categoryIds }),
            ...(scripturesChanged && { scriptures }),
            ...(input.durationSeconds && input.durationSeconds !== before?.durationSeconds && { duration_seconds: wholeSeconds(input.durationSeconds) }),
            publication: input.status,
            ...(input.status === "scheduled" && input.publishedAt && { published_at: input.publishedAt }),
          },
        });
        if (result.error) return { error: result.error };
        return { data: toAdminSermon((result.data as { data: ApiSermon }).data) };
      },
      invalidatesTags: [...CHANGED, "Curation"],
    }),
    // Saves a recording's length, read in the browser, on a sermon that has none.
    setSermonDuration: builder.mutation<null, { id: string; seconds: number }>({
      query: ({ id, seconds }) => ({ url: `/admin/sermons/${encodeURIComponent(id)}`, method: "PATCH", body: { duration_seconds: wholeSeconds(seconds) } }),
      transformResponse: () => null,
      invalidatesTags: ["Sermons"],
    }),
    deleteSermon: builder.mutation<null, string>({
      query: (id) => ({ url: "/admin/sermons/bulk", method: "DELETE", body: { sermon_ids: [id] } }),
      transformResponse: () => null,
      invalidatesTags: [...CHANGED, "Curation", "Reports"],
    }),
    // All or nothing: if any of them is missing, the API deletes none (404). Their audio and pictures are removed
    // from storage afterwards.
    deleteSermons: builder.mutation<{ deleted: number }, string[]>({
      query: (ids) => ({ url: "/admin/sermons/bulk", method: "DELETE", body: { sermon_ids: [...new Set(ids)] } }),
      transformResponse: ({ data }: { data?: { deletedCount?: number; deleted_count?: number } }, _meta, ids) => ({
        deleted: data?.deletedCount ?? data?.deleted_count ?? new Set(ids).size,
      }),
      invalidatesTags: [...CHANGED, "Curation", "Reports"],
    }),
    // The API has no bulk edit, so each sermon is changed in turn; it stops at the first refusal.
    bulkUpdateSermons: builder.mutation<{ updated: number }, BulkSermonAction>({
      async queryFn(action, _api, _extraOptions, fetch) {
        let updated = 0;
        for (const id of action.ids) {
          let body: Record<string, unknown>;
          if (action.action === "set_category") {
            // It becomes the main category; the sermon's others stay.
            const current = await fetch(`/sermons/${encodeURIComponent(id)}`);
            if (current.error) return { error: current.error };
            const others = ((current.data as { data: ApiSermon }).data.categories ?? []).map((category) => category.id).filter((other) => other !== action.categoryId);
            body = { category_ids: [action.categoryId, ...others] };
          } else if (action.action === "change_speaker") body = { speaker_id: action.speakerId };
          else body = { publication: action.action === "publish" ? "published" : "draft" };
          const result = await fetch({ url: `/admin/sermons/${encodeURIComponent(id)}`, method: "PATCH", body });
          if (result.error) {
            if (updated === 0) return { error: result.error };
            const reason = (result.error.data as { error?: { message?: string } } | undefined)?.error?.message;
            return failure(Number(result.error.status) || 500, "partly_updated", `Changed ${updated} of ${action.ids.length} before one was refused${reason ? `: ${reason}` : "."}`);
          }
          updated++;
        }
        return { data: { updated } };
      },
      invalidatesTags: [...CHANGED],
    }),

    // ---- Categories and speakers ----
    // Every category, each with its sermon count (drafts and scheduled ones included, for an admin).
    getAdminCategories: builder.query<AdminCategory[], void>({
      async queryFn(_arg, _api, _extraOptions, fetch) {
        const list = await allPages<ApiCategory>(fetch, "/categories");
        if ("error" in list) return list;
        const counts = await eachOf(list.data, async (category): Promise<Result<number>> => {
          const result = await fetch(`/categories/${encodeURIComponent(category.id)}/sermon-count`);
          if (result.error) return { error: result.error };
          // The docs say sermon_count; the API answers sermonCount.
          const data = (result.data as { data?: { sermonCount?: number; sermon_count?: number } }).data;
          return { data: data?.sermonCount ?? data?.sermon_count ?? 0 };
        });
        if ("error" in counts) return counts;
        return { data: list.data.map((category, index) => toCategory(category, counts.data[index])) };
      },
      providesTags: ["Library"],
    }),
    createCategory: builder.mutation<AdminCategory, CategoryInput>({
      query: (body) => ({ url: "/admin/categories", method: "POST", body }),
      transformResponse: ({ data }: { data: ApiCategory }) => toCategory(data),
      // Into the list at once, so every category picker on the page can name it (one added in a bulk upload's file can
      // be copied to the others) while the list reloads with the counts.
      async onQueryStarted(_input, { dispatch, queryFulfilled }) {
        try {
          const { data: category } = await queryFulfilled;
          dispatch(
            adminApi.util.updateQueryData("getAdminCategories", undefined, (categories) => {
              if (!categories.some((other) => other.id === category.id)) categories.push(category);
            })
          );
        } catch {
          // Refused: nothing to add.
        }
      },
      invalidatesTags: [...CHANGED],
    }),
    updateCategory: builder.mutation<AdminCategory, { id: string; input: CategoryInput }>({
      query: ({ id, input }) => ({ url: `/admin/categories/${encodeURIComponent(id)}`, method: "PATCH", body: input }),
      transformResponse: ({ data }: { data: ApiCategory }) => toCategory(data),
      invalidatesTags: [...CHANGED],
    }),
    // The API refuses (409) while any sermon is still in it.
    removeCategory: builder.mutation<null, string>({
      query: (id) => ({ url: `/admin/categories/${encodeURIComponent(id)}`, method: "DELETE" }),
      transformResponse: () => null,
      invalidatesTags: [...CHANGED],
    }),
    reorderCategories: builder.mutation<AdminCategory[], string[]>({
      query: (ids) => ({ url: "/admin/categories/order", method: "PUT", body: { ids } }),
      transformResponse: ({ data }: { data: AdminCategory[] }) => data,
      // Shows the new order at once; put back if the API refuses it.
      async onQueryStarted(ids, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          adminApi.util.updateQueryData("getAdminCategories", undefined, (categories) =>
            ids.map((id) => categories.find((category) => category.id === id)!).filter(Boolean)
          )
        );
        await queryFulfilled.catch(() => patch.undo());
      },
      invalidatesTags: ["History"],
    }),
    // Every speaker, each with their sermon count (the API has no count of its own, so it's a one-row page of
    // their sermons: its total, drafts and scheduled ones included for an admin).
    getAdminSpeakers: builder.query<AdminSpeaker[], void>({
      async queryFn(_arg, _api, _extraOptions, fetch) {
        const list = await allPages<ApiSpeaker>(fetch, "/speakers");
        if ("error" in list) return list;
        const counts = await eachOf(list.data, async (speaker): Promise<Result<number>> => {
          const result = await fetch({ url: "/sermons", params: { speaker_id: speaker.id, page: 1, limit: 1 } });
          if (result.error) return { error: result.error };
          return { data: (result.data as ApiPage<unknown>).meta.totalEntries };
        });
        if ("error" in counts) return counts;
        return { data: list.data.map((speaker, index) => toSpeaker(speaker, counts.data[index])) };
      },
      providesTags: ["Library"],
    }),
    createSpeaker: builder.mutation<AdminSpeaker, SpeakerInput & { imageUrl?: string | null }>({
      query: ({ imageUrl, ...input }) => ({ url: "/admin/speakers", method: "POST", body: { ...input, ...(imageUrl && { imageUrl }) } }),
      transformResponse: ({ data }: { data: ApiSpeaker }) => toSpeaker(data),
      invalidatesTags: [...CHANGED],
    }),
    // imageUrl null takes the photo away.
    updateSpeaker: builder.mutation<AdminSpeaker, { id: string; input: SpeakerInput & { imageUrl?: string | null } }>({
      query: ({ id, input }) => ({ url: `/admin/speakers/${encodeURIComponent(id)}`, method: "PATCH", body: input }),
      transformResponse: ({ data }: { data: ApiSpeaker }) => toSpeaker(data),
      invalidatesTags: [...CHANGED],
    }),
    // The API refuses (409) while any sermon is still theirs.
    removeSpeaker: builder.mutation<null, string>({
      query: (id) => ({ url: `/admin/speakers/${encodeURIComponent(id)}`, method: "DELETE" }),
      transformResponse: () => null,
      invalidatesTags: [...CHANGED],
    }),
    mergeSpeakers: builder.mutation<AdminSpeaker, { fromId: string; intoId: string }>({
      query: (body) => ({ url: "/admin/speakers/merge", method: "POST", body }),
      transformResponse: ({ data }: { data: AdminSpeaker }) => data,
      invalidatesTags: [...CHANGED],
    }),

    // ---- Home and curation ----
    // One set of settings for Home, kept as a draft until it's published.
    getCuration: builder.query<CurationState, void>({
      query: () => "/admin/home-curation",
      transformResponse: ({ data }: { data: ApiCurationState }) => toCurationState(data),
      providesTags: ["Curation"],
    }),
    saveCurationDraft: builder.mutation<null, { draft: Curation; lockVersion: number }>({
      query: ({ draft, lockVersion }) => ({ url: "/admin/home-curation/draft", method: "PUT", body: { config: apiCurationConfig(draft), lock_version: lockVersion } }),
      transformResponse: () => null,
      // Not after a failure: a refetch would start the form again from the server's copy, losing the edits.
      invalidatesTags: (_result, error) => (error ? [] : ["Curation"]),
    }),
    // Saves the edits first (when there are any), then publishes the saved draft.
    publishCuration: builder.mutation<null, { draft: Curation | null; lockVersion: number }>({
      async queryFn({ draft, lockVersion }, _api, _extraOptions, fetch) {
        let version = lockVersion;
        if (draft) {
          const saved = await fetch({ url: "/admin/home-curation/draft", method: "PUT", body: { config: apiCurationConfig(draft), lock_version: version } });
          if (saved.error) return { error: saved.error };
          version = lockVersionOf(saved) ?? version + 1;
        }
        const published = await fetch({ url: "/admin/home-curation/publish", method: "POST", body: { lock_version: version } });
        return published.error ? { error: published.error } : { data: null };
      },
      invalidatesTags: (_result, error) => (error ? [] : ["Curation", "History"]),
    }),
    // Throws the saved draft away: back to what's published.
    discardCurationDraft: builder.mutation<null, { lockVersion: number }>({
      query: ({ lockVersion }) => ({ url: "/admin/home-curation/discard", method: "POST", body: { lock_version: lockVersion } }),
      transformResponse: () => null,
      invalidatesTags: (_result, error) => (error ? [] : ["Curation"]),
    }),

    // ---- Users ----
    // Listener accounts (admins aren't listed), newest first, by name or email and status. The counts are for the
    // current search.
    getListeners: builder.query<ListenerPage, { q?: string; status?: "all" | ListenerStatus; page?: number; pageSize?: number }>({
      query: ({ q, status = "all", page = 1, pageSize = LISTENER_PAGE_SIZE }) => ({
        url: "/admin/users",
        params: { status, page, page_size: pageSize, ...(q?.trim() && { search: q.trim() }) },
      }),
      transformResponse: ({ data }: { data: ApiListenerList }, _meta, { pageSize: asked = LISTENER_PAGE_SIZE }): ListenerPage => {
        const items = data.users.map(toListener);
        const pageSize = data.pagination?.pageSize ?? data.pagination?.page_size ?? asked;
        const total = data.pagination?.total ?? items.length;
        const counts = data.counts ?? {};
        return {
          items,
          page: data.pagination?.page ?? 1,
          pageSize,
          total,
          totalPages: data.pagination?.totalPages ?? data.pagination?.total_pages ?? Math.ceil(total / Math.max(1, pageSize)),
          counts: { all: counts.all ?? total, verified: counts.verified ?? 0, unverified: counts.unverified ?? 0, deactivated: counts.deactivated ?? 0 },
        };
      },
      providesTags: ["Users"],
    }),
    // One account, fresh: its devices, saved sermons and last activity.
    getListener: builder.query<Listener, string>({
      query: (id) => `/admin/users/${encodeURIComponent(id)}`,
      transformResponse: ({ data }: { data: ApiListener }) => toListener(data),
      providesTags: (_result, _error, id) => [{ type: "Users", id }],
    }),
    // The API answers each with a message, not the account, so the list and the account are fetched again.
    listenerAction: builder.mutation<null, { id: string; action: ListenerAction }>({
      query: ({ id, action }) => ({ url: `/admin/users/${encodeURIComponent(id)}/${LISTENER_ACTION_PATH[action]}`, method: "POST" }),
      transformResponse: () => null,
      invalidatesTags: ["Users"],
    }),

    // ---- Reports ----
    // Listeners' reports, newest first, by status and/or sermon.
    getReports: builder.query<ReportPage, ReportFilter>({
      query: ({ status, sermonId, page = 1, pageSize = REPORT_PAGE_SIZE }) => ({
        url: "/admin/sermon-reports",
        params: { status, sermon_id: sermonId, page, page_size: pageSize },
      }),
      transformResponse: ({ data, meta }: { data: ApiSermonReport[]; meta?: ApiPageMeta }, _meta, { pageSize = REPORT_PAGE_SIZE }) =>
        toReportPage(data, meta, pageSize),
      providesTags: [REPORT_LISTS],
    }),
    // How many reports have each status: one page of one per status, for its total.
    getReportCounts: builder.query<Record<ReportStatus, number>, void>({
      async queryFn(_arg, _api, _extraOptions, fetch) {
        const results = await Promise.all(
          REPORT_STATUSES.map((status) => fetch({ url: "/admin/sermon-reports", params: { status, page_size: 1 } }))
        );
        const failed = results.find((result) => result.error);
        if (failed?.error) return { error: failed.error };
        return { data: Object.fromEntries(REPORT_STATUSES.map((status, index) => [status, totalOf(results[index])])) as Record<ReportStatus, number> };
      },
      providesTags: [REPORT_LISTS],
    }),
    getReport: builder.query<SermonReport, string>({
      query: (id) => `/admin/sermon-reports/${encodeURIComponent(id)}`,
      transformResponse: ({ data }: { data: ApiSermonReport }) => toSermonReport(data),
      providesTags: (_result, _error, id) => [{ type: "Reports", id }],
      // Fetched fresh each time the dialog opens, never from a copy left from earlier.
      keepUnusedDataFor: 0,
    }),
    setReportStatus: builder.mutation<SermonReport, { id: string; status: ReportStatus }>({
      query: ({ id, status }) => ({ url: `/admin/sermon-reports/${encodeURIComponent(id)}`, method: "PATCH", body: { status } }),
      transformResponse: ({ data }: { data: ApiSermonReport }) => toSermonReport(data),
      // The report itself is updated at once; the lists and counts are fetched again.
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(adminApi.util.upsertQueryData("getReport", id, data));
        } catch {
          // The caller shows the failure.
        }
      },
      invalidatesTags: [REPORT_LISTS],
    }),
    // Soft delete: it leaves every list, but the API keeps the row, so the listener still can't report that sermon
    // again. Only the lists are refreshed: the report itself would answer 404 now.
    deleteReport: builder.mutation<null, string>({
      query: (id) => ({ url: `/admin/sermon-reports/${encodeURIComponent(id)}`, method: "DELETE" }),
      transformResponse: () => null,
      invalidatesTags: [REPORT_LISTS],
    }),

    // ---- History ----
    getHistory: builder.query<HistoryEntry[], void>({
      query: () => "/admin/history",
      transformResponse: ({ data }: { data: HistoryEntry[] }) => data,
      providesTags: ["History"],
    }),
  }),
});

export const {
  useAdminSignInMutation,
  useGetAdminSessionQuery,
  useAdminSignOutMutation,
  useGetOverviewQuery,
  useGetListeningActivityQuery,
  useGetAdminSermonsQuery,
  useGetAdminSermonQuery,
  useCreateSermonMutation,
  useUpdateSermonMutation,
  useSetSermonDurationMutation,
  useDeleteSermonMutation,
  useDeleteSermonsMutation,
  useBulkUpdateSermonsMutation,
  useGetAdminCategoriesQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useRemoveCategoryMutation,
  useReorderCategoriesMutation,
  useGetAdminSpeakersQuery,
  useCreateSpeakerMutation,
  useUpdateSpeakerMutation,
  useRemoveSpeakerMutation,
  useMergeSpeakersMutation,
  useGetCurationQuery,
  useSaveCurationDraftMutation,
  usePublishCurationMutation,
  useDiscardCurationDraftMutation,
  useGetListenersQuery,
  useGetListenerQuery,
  useListenerActionMutation,
  useGetReportsQuery,
  useGetReportCountsQuery,
  useGetReportQuery,
  useSetReportStatusMutation,
  useDeleteReportMutation,
  useGetHistoryQuery,
} = adminApi;
