// The admin side's records. Admin sign-in, categories and speakers come from the GodsWheel API (mapped in
// api/adminApi.ts). TODO(backend): the rest have no API endpoint yet, so their shapes are this app's proposal; the
// in-browser mock (src/lib/api/mock/handlers/admin) answers in exactly these shapes.

import type { ReportReason } from "@/features/reports/types";

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  role: "admin";
}

export interface AdminSignInRequest {
  email: string;
  password: string;
}

// ---- Sermons ----

export type SermonStatus = "published" | "draft" | "scheduled";

// What a sermon is missing that listeners would notice.
// What a sermon still needs before it's complete. The thumbnail isn't one: it's optional (listeners see the main
// category's artwork without one).
export type MissingInfo = "category" | "description";

// A passage, chosen from lists in the editor so it always matches a real book, chapter and verses.
export interface AdminScripture {
  // The book's name as the Bible reader spells it, e.g. "1 Samuel", "Psalms".
  book: string;
  chapter: number;
  startVerse?: number;
  endVerse?: number;
}

export interface AdminSermon {
  id: string;
  title: string;
  speakerId: string | null;
  // In display order; the first is the main one (cover art, the card's label).
  categoryIds: string[];
  durationSeconds: number | null;
  thumbnailUrl: string | null;
  description: string;
  language: string;
  // Where the recording comes from, e.g. a ministry or event. Optional.
  source: string;
  scriptures: AdminScripture[];
  // The uploaded file's name, when known (catalogue sermons only say that they have audio).
  audioFileName: string | null;
  hasAudio: boolean;
  status: SermonStatus;
  // When it went (or goes) live: the publish time, or the scheduled time.
  publishedAt: string | null;
  updatedAt: string;
  updatedBy: string | null;
  // Worked out by the API from the fields above.
  missing: MissingInfo[];
}

// What the editor sends to create or change a sermon.
export type AdminSermonInput = Pick<
  AdminSermon,
  | "title"
  | "speakerId"
  | "categoryIds"
  | "durationSeconds"
  | "thumbnailUrl"
  | "description"
  | "language"
  | "source"
  | "scriptures"
  | "audioFileName"
  | "hasAudio"
  | "status"
  | "publishedAt"
>;

export type SermonStatusFilter = "all" | SermonStatus | "missing";

export interface AdminSermonQuery {
  status?: SermonStatusFilter;
  // With status "missing": only sermons missing this.
  missing?: MissingInfo;
  q?: string;
  speakerId?: string;
  categoryId?: string;
  page?: number;
}

export interface AdminSermonPage {
  items: AdminSermon[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  // How many sermons each status tab would show, ignoring the other filters.
  counts: Record<SermonStatusFilter, number>;
}

export type BulkSermonAction =
  | { action: "set_category"; ids: string[]; categoryId: string }
  | { action: "change_speaker"; ids: string[]; speakerId: string }
  | { action: "unpublish"; ids: string[] }
  | { action: "publish"; ids: string[] };

// ---- Categories and speakers ----

export interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  sermonCount: number;
}

export interface AdminSpeaker {
  id: string;
  name: string;
  bio: string;
  imageUrl: string | null;
  sermonCount: number;
}

export interface CategoryInput {
  name: string;
  description: string;
}

export interface SpeakerInput {
  name: string;
  bio: string;
}

// ---- Dashboard ----

export interface AdminOverview {
  publishedCount: number;
  speakerCount: number;
  categoryCount: number;
  // From the API's listening stats: plays (at least 30 seconds listened) and new listener accounts this week. Null
  // when the stats couldn't be loaded.
  playsThisWeek: number | null;
  newListenersThisWeek: number | null;
  attention: {
    noCategory: { count: number; examples: string[] };
    placeholderDescriptions: { count: number };
    // Reports from listeners that no admin has looked at yet.
    pendingReports: { count: number; oldestAt: string | null };
  };
  recentlyPublished: AdminSermon[];
}

export type ListeningPeriod = "this_week" | "last_30_days";

export interface ListeningDay {
  // YYYY-MM-DD.
  date: string;
  plays: number;
  minutesListened: number;
  // 0 to 100.
  completionRate: number;
}

export interface ListeningActivity {
  period: ListeningPeriod;
  totalPlays: number;
  minutesListened: number;
  // 0 to 100.
  completionRate: number;
  days: ListeningDay[];
}

// ---- Home and curation ----

export interface DayVerse {
  // YYYY-MM-DD. The API picks the verse by the UTC date, so these are UTC days.
  date: string;
  // e.g. "Isaiah 40:31".
  reference: string;
  // e.g. "KJV"; the editor takes the words from the app's own KJV.
  translation: string;
  text: string;
}

export interface Curation {
  lead: {
    mode: "newest" | "pick";
    sermonId: string | null;
    // YYYY-MM-DD; after it, Home goes back to the newest sermon. Null: no end.
    until: string | null;
  };
  // "For your listening", in order.
  picks: string[];
  verses: DayVerse[];
}

// A sermon Home's settings name, as the API describes it.
export interface CuratedSermon {
  id: string;
  title: string;
  speakerName: string | null;
  durationSeconds: number | null;
  thumbnailUrl: string | null;
}

// GET /admin/home-curation: the draft being edited and what listeners see now.
export interface CurationState {
  draft: Curation;
  published: Curation;
  // The saved draft differs from what's published.
  hasUnpublishedChanges: boolean;
  publishedAt: string | null;
  // Sent back with every change; the API refuses one made against an older version (409).
  lockVersion: number;
  // The sermons the draft and published settings name. One that's been deleted is missing.
  sermons: Record<string, CuratedSermon>;
}

export const MAX_PICKS = 8;

// ---- Users ----

export type ListenerStatus = "verified" | "unverified" | "deactivated";

// A listener's account as an admin sees it (GET /admin/users, /admin/users/:id): its state and counts, never what
// they wrote or listened to.
export interface Listener {
  id: string;
  fullName: string;
  email: string;
  status: ListenerStatus;
  joinedAt: string;
  emailVerifiedAt: string | null;
  deactivatedAt: string | null;
  // The last request they made signed in (updated at most every five minutes), and when they last signed in.
  lastActiveAt: string | null;
  lastSignedInAt: string | null;
  savedCount: number;
  // Sessions still valid; the API keeps no device names.
  deviceCount: number;
}

export interface ListenerPage {
  items: Listener[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  // How many accounts each status pill would show, for the current search.
  counts: Record<"all" | ListenerStatus, number>;
}

// What an admin can do to an account.
export type ListenerAction = "resend_verification" | "sign_out_everywhere" | "deactivate" | "reactivate";

// ---- Reports ----

// A report starts pending; an admin can move it to any other status, and back.
export type ReportStatus = "pending" | "under_review" | "resolved" | "dismissed";

// One listener's report about one sermon (GET /admin/sermon-reports).
export interface SermonReport {
  id: string;
  status: ReportStatus;
  // The listener app puts the reason first in the description ("Wrong information: …"); null when it doesn't lead
  // with one, and then details is the whole description.
  reason: ReportReason | null;
  details: string;
  createdAt: string;
  updatedAt: string;
  sermon: { id: string; title: string; slug: string | null } | null;
  reporter: { id: string; name: string | null; email: string | null } | null;
}

export interface ReportPage {
  items: SermonReport[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface ReportFilter {
  status?: ReportStatus;
  sermonId?: string;
  page?: number;
  pageSize?: number;
}

// ---- History ----

export interface HistoryEntry {
  id: string;
  at: string;
  adminName: string;
  // e.g. "Published", "Edited", "Removed category".
  action: string;
  // What it was done to, e.g. a sermon's title.
  target: string;
  detail?: string;
}
