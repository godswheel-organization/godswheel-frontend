import { findBook } from "@/features/bible/lib/books";
import type {
  AdminScripture,
  AdminSermon,
  Curation,
  HistoryEntry,
  MissingInfo,
  ReportStatus,
} from "@/features/admin/types";
import type { ApiPage, ApiSermon, ApiSermonSummary } from "@/features/sermons/lib/apiSermon";
import { libraryVersion } from "@/features/admin/lib/libraryVersion";
import { API_BASE_URL } from "../../../auth/apiBase";
import { field, text, type MockContext } from "../../http";
import { records, type StoredUser } from "../../records";
import type { MockStore } from "../../store";
import { REPORTS_KEY } from "../reports";

// The admin mock's data: one record in the mock store, made on first use from the live API's catalogue (so the
// admin side starts with the real sermons, categories and speakers) and changed only by the admin endpoints.
// Nothing here reaches the live API: TODO(backend) until the admin endpoints exist there.

export type StoredSermon = Omit<AdminSermon, "missing">;

export interface StoredCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
}

export interface StoredSpeaker {
  id: string;
  name: string;
  bio: string;
  imageUrl: string | null;
}

export interface ListenerMeta {
  deactivated?: boolean;
  lastActiveAt?: string | null;
  devices?: number;
}

export interface AdminState {
  sermons: StoredSermon[];
  // In the order the app shows them.
  categories: StoredCategory[];
  speakers: StoredSpeaker[];
  curation: Curation;
  // Newest first.
  history: HistoryEntry[];
  // Reports are kept where the listener app's mock puts them (REPORTS_KEY); only their status lives here.
  reportStatus: Record<string, ReportStatus>;
  listeners: Record<string, ListenerMeta>;
}

export type Catalogue = Pick<AdminState, "sermons" | "categories" | "speakers">;

const STATE_KEY = "admin:state";
const HISTORY_LIMIT = 500;

// ---- Loading the catalogue from the live API ----

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`);
  if (!response.ok) throw new Error(`GET ${path} answered ${response.status}`);
  return (await response.json()) as T;
}

async function allPages<T>(path: string): Promise<T[]> {
  const items: T[] = [];
  for (let page = 1; page <= 20; page++) {
    const { data, meta } = await getJson<ApiPage<T>>(`${path}?page=${page}&limit=100`);
    items.push(...data);
    if (!meta?.hasNextPage) break;
  }
  return items;
}

// Runs `task` over `items`, a few at a time.
async function mapLimit<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

interface ApiSpeaker {
  id: string;
  name: string;
  bio?: string | null;
  imageUrl?: string | null;
}

interface ApiCategory {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
}

function toStoredScripture(scripture: NonNullable<ApiSermon["scriptures"]>[number]): AdminScripture | null {
  const book = scripture.book ? findBook(scripture.book) : undefined;
  if (!book || !scripture.chapter) return null;
  return {
    book: book.name,
    chapter: scripture.chapter,
    ...(scripture.startVerse ? { startVerse: scripture.startVerse } : {}),
    ...(scripture.endVerse ? { endVerse: scripture.endVerse } : {}),
  };
}

// The list gives summaries; descriptions and passages come with each sermon's full record.
const toStoredCategory = (category: ApiCategory): StoredCategory => ({
  id: category.id,
  name: category.name,
  slug: category.slug,
  description: category.description?.trim() ?? "",
});

const toStoredSpeaker = (speaker: ApiSpeaker): StoredSpeaker => ({
  id: speaker.id,
  name: speaker.name,
  bio: speaker.bio?.trim() ?? "",
  imageUrl: speaker.imageUrl ?? null,
});

// The live categories and speakers, read again when one is changed through the API (libraryVersion) and otherwise
// at most once a minute.
const LIBRARY_TTL_MS = 60_000;
let liveLibrary: { version: number; at: number; promise: Promise<Pick<Catalogue, "categories" | "speakers">> } | null = null;

function loadLiveLibrary() {
  const version = libraryVersion();
  if (!liveLibrary || liveLibrary.version !== version || Date.now() - liveLibrary.at > LIBRARY_TTL_MS) {
    const promise = Promise.all([allPages<ApiCategory>("/categories"), allPages<ApiSpeaker>("/speakers")]).then(([categories, speakers]) => ({
      categories: categories.map(toStoredCategory),
      speakers: speakers.map(toStoredSpeaker),
    }));
    const entry = { version, at: Date.now(), promise };
    liveLibrary = entry;
    promise.catch(() => {
      if (liveLibrary === entry) liveLibrary = null;
    });
  }
  return liveLibrary.promise;
}

// Categories and speakers are managed on the real API now, so the mock's copy follows it: anything added there can
// be chosen for a mock sermon, and a sermon loses a category or speaker the API no longer has. Before the mock is
// seeded there's nothing to follow (seeding reads them live anyway); if the API can't be reached, the copy stays.
export async function syncLiveLibrary(store: MockStore) {
  const state = await store.get<AdminState>(STATE_KEY);
  if (!state) return;
  let live: Awaited<ReturnType<typeof loadLiveLibrary>>;
  try {
    live = await loadLiveLibrary();
  } catch {
    return;
  }
  if (JSON.stringify([state.categories, state.speakers]) === JSON.stringify([live.categories, live.speakers])) return;
  const categoryIds = new Set(live.categories.map((category) => category.id));
  const speakerIds = new Set(live.speakers.map((speaker) => speaker.id));
  state.categories = live.categories;
  state.speakers = live.speakers;
  for (const sermon of state.sermons) {
    sermon.categoryIds = sermon.categoryIds.filter((id) => categoryIds.has(id));
    if (sermon.speakerId && !speakerIds.has(sermon.speakerId)) sermon.speakerId = null;
  }
  await store.set(STATE_KEY, state);
}

export async function loadLiveCatalogue(): Promise<Catalogue> {
  const [summaries, categories, speakers] = await Promise.all([
    allPages<ApiSermonSummary>("/sermons"),
    allPages<ApiCategory>("/categories"),
    allPages<ApiSpeaker>("/speakers"),
  ]);
  const full = await mapLimit(summaries, 6, (summary) => getJson<{ data: ApiSermon }>(`/sermons/${summary.id}`).then((r) => r.data));
  return {
    categories: categories.map(toStoredCategory),
    speakers: speakers.map(toStoredSpeaker),
    sermons: full.map((sermon) => ({
      id: sermon.id,
      title: sermon.title,
      speakerId: sermon.speaker?.id ?? null,
      categoryIds: (sermon.categories ?? []).map((category) => category.id),
      durationSeconds: sermon.durationSeconds ?? null,
      thumbnailUrl: sermon.thumbnailUrl ?? null,
      description: sermon.description?.trim() ?? "",
      language: sermon.language?.trim() || "English",
      source: "",
      scriptures: (sermon.scriptures ?? []).map(toStoredScripture).filter((s): s is AdminScripture => s !== null),
      audioFileName: null,
      hasAudio: true,
      status: "published",
      publishedAt: sermon.publishedAt ?? null,
      updatedAt: sermon.publishedAt ?? new Date(0).toISOString(),
      updatedBy: null,
    })),
  };
}

// ---- Example listeners and reports (mock only) ----

const daysAgo = (now: Date, days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

// Fictional people with example.com addresses, so the Users screen has someone to help.
function exampleListeners(now: Date): { user: StoredUser; meta: ListenerMeta }[] {
  const person = (id: string, fullName: string, email: string, joined: number, verified: boolean) => {
    const [firstName, ...rest] = fullName.split(" ");
    return { id, firstName, lastName: rest.join(" "), email, passwordHash: "", emailVerified: verified, createdAt: daysAgo(now, joined) };
  };
  return [
    { user: person("user_example_grace", "Grace Adeyemi", "grace@example.com", 2, false), meta: { lastActiveAt: null, devices: 0 } },
    { user: person("user_example_david", "David Okoro", "david@example.com", 4, true), meta: { lastActiveAt: daysAgo(now, 0.1), devices: 2 } },
    { user: person("user_example_mary", "Mary Ibe", "mary@example.com", 5, true), meta: { lastActiveAt: daysAgo(now, 1), devices: 1 } },
    { user: person("user_example_samuel", "Samuel Eze", "samuel@example.com", 8, true), meta: { lastActiveAt: daysAgo(now, 7), devices: 0, deactivated: true } },
  ];
}

// About real catalogue sermons, by title; one whose sermon isn't there is left out.
function exampleReports(sermons: StoredSermon[], now: Date) {
  const byTitle = (title: string) => sermons.find((s) => s.title === title);
  const report = (id: string, sermon: StoredSermon | undefined, reason: string, details: string, hoursAgo: number) =>
    sermon && { id, sermonId: sermon.id, reason, details, email: null, userId: null, createdAt: daysAgo(now, hoursAgo / 24) };
  return [
    report("report_example_1", byTitle("Hope"), "other", "It stops at about 12 minutes and won't continue.", 50),
    report("report_example_2", byTitle("Hope"), "other", "Audio cuts out partway through.", 30),
    report("report_example_3", byTitle("A Jewish Look at Jesus"), "wrong_information", "The description doesn't match what the sermon is about.", 20),
    report("report_example_4", byTitle("Private Piety"), "other", "Very quiet even at full volume.", 3),
  ].filter(Boolean);
}

// ---- The stored state ----

export async function seedAdminState(store: MockStore, catalogue: Catalogue, now = new Date()): Promise<AdminState> {
  const state: AdminState = {
    // A copy: the store (IndexedDB clones; the tests' in-memory one doesn't) must never share objects with the caller.
    ...structuredClone(catalogue),
    curation: { lead: { mode: "newest", sermonId: null, until: null }, picks: [], verses: [] },
    history: [],
    reportStatus: {},
    listeners: {},
  };

  const db = records(store);
  const users = await db.users.all();
  const examples = exampleListeners(now).filter(({ user }) => !users.some((existing) => existing.id === user.id));
  await db.users.save([...users, ...examples.map(({ user }) => user)]);
  for (const { user, meta } of examples) state.listeners[user.id] = meta;

  const reports = (await store.get<{ id: string }[]>(REPORTS_KEY)) ?? [];
  const newReports = exampleReports(catalogue.sermons, now).filter((r) => !reports.some((existing) => existing.id === r!.id));
  await store.set(REPORTS_KEY, [...reports, ...newReports]);

  await store.set(STATE_KEY, state);
  return state;
}

// One load of the live catalogue per store, even when several calls arrive at once. A failure isn't kept.
const seeding = new WeakMap<MockStore, Promise<AdminState>>();

export async function loadAdminState(context: Pick<MockContext, "store" | "now">, loader = loadLiveCatalogue): Promise<AdminState> {
  const stored = await context.store.get<AdminState>(STATE_KEY);
  const state =
    stored ??
    (await (() => {
      let pending = seeding.get(context.store);
      if (!pending) {
        pending = loader().then((catalogue) => seedAdminState(context.store, catalogue, context.now()));
        pending.catch(() => seeding.delete(context.store));
        seeding.set(context.store, pending);
      }
      return pending;
    })());
  return publishDue(state, context.now());
}

export async function saveAdminState(store: MockStore, state: AdminState) {
  await store.set(STATE_KEY, state);
}

// A scheduled sermon whose time has come counts as published.
function publishDue(state: AdminState, now: Date): AdminState {
  for (const sermon of state.sermons) {
    if (sermon.status === "scheduled" && sermon.publishedAt && new Date(sermon.publishedAt) <= now) sermon.status = "published";
  }
  return state;
}

export function logAction(state: AdminState, context: Pick<MockContext, "now">, adminName: string, action: string, target: string, detail?: string) {
  state.history.unshift({
    id: `history_${crypto.randomUUID()}`,
    at: context.now().toISOString(),
    adminName,
    action,
    target,
    ...(detail ? { detail } : {}),
  });
  state.history.length = Math.min(state.history.length, HISTORY_LIMIT);
}

// ---- Derived facts ----

// A description shared word for word by several sermons is a placeholder (the catalogue was loaded with one).
const PLACEHOLDER_REPEATS = 3;

export function placeholderDescriptions(sermons: StoredSermon[]): Set<string> {
  const counts = new Map<string, number>();
  for (const sermon of sermons) if (sermon.description) counts.set(sermon.description, (counts.get(sermon.description) ?? 0) + 1);
  return new Set([...counts].filter(([, count]) => count >= PLACEHOLDER_REPEATS).map(([description]) => description));
}

export function withMissing(sermon: StoredSermon, placeholders: Set<string>): AdminSermon {
  const missing: MissingInfo[] = [];
  if (sermon.categoryIds.length === 0) missing.push("category");
  if (!sermon.thumbnailUrl) missing.push("thumbnail");
  if (!sermon.description || placeholders.has(sermon.description)) missing.push("description");
  return { ...sermon, missing };
}

// Newest first: by publish (or scheduled) time, drafts by their last edit.
export const byNewest = (a: StoredSermon, b: StoredSermon) =>
  (b.publishedAt ?? b.updatedAt).localeCompare(a.publishedAt ?? a.updatedAt);

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// ---- Request reading ----

export const ids = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === "string" && id.length > 0) : [];

export const textField = (body: unknown, name: string) => text(field(body, name));
