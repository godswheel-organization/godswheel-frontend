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
    openReports: { count: number; oldestAt: string | null };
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
  // YYYY-MM-DD, in the listener's own calendar.
  date: string;
  // e.g. "Isaiah 40:31". The text comes from the app's own Bible (KJV).
  reference: string;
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

export const MAX_PICKS = 8;

// ---- Users ----

export type ListenerStatus = "verified" | "unverified" | "deactivated";

export interface Listener {
  id: string;
  fullName: string;
  email: string;
  status: ListenerStatus;
  joinedAt: string;
  lastActiveAt: string | null;
  savedCount: number;
  deviceCount: number;
}

export interface ListenerPage {
  items: Listener[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  // How many accounts each status pill would show, ignoring the search.
  counts: Record<"all" | ListenerStatus, number>;
}

export type ListenerAction = "resend_verification" | "sign_out_everywhere" | "deactivate" | "reactivate";

// ---- Reports ----

export type ReportStatus = "open" | "resolved" | "dismissed";

// Reports with the same sermon and reason, grouped: "2 listeners" rather than two cards.
export interface ReportGroup {
  id: string;
  reason: ReportReason;
  status: ReportStatus;
  sermon: { id: string; title: string; speakerName: string | null; durationSeconds: number | null } | null;
  reports: { id: string; details: string; email: string | null; createdAt: string }[];
  firstAt: string;
  lastAt: string;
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
