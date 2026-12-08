import { findBook } from "@/features/bible/lib/books";
import type { AdminScripture, MissingInfo, SermonStatus, SermonStatusFilter } from "@/features/admin/types";
import { fail, field, invalid, noContent, ok, type MockResponse, type MockRoute } from "../../http";
import { adminContext, catalogueUnavailable } from "./context";
import { openReportGroups } from "./reports";
import {
  byNewest,
  ids,
  logAction,
  placeholderDescriptions,
  saveAdminState,
  textField,
  withMissing,
  type AdminState,
  type StoredSermon,
} from "./state";

const STATUSES: SermonStatus[] = ["published", "draft", "scheduled"];
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;
export const TITLE_MAX = 160;
export const DESCRIPTION_MAX = 600;

const scriptureLabel = ({ book, chapter, startVerse, endVerse }: AdminScripture) =>
  `${book} ${chapter}${startVerse ? `:${startVerse}${endVerse && endVerse !== startVerse ? `-${endVerse}` : ""}` : ""}`;

function matchesSearch(sermon: StoredSermon, state: AdminState, words: string): boolean {
  if (!words) return true;
  const speaker = state.speakers.find((s) => s.id === sermon.speakerId)?.name ?? "";
  const haystack = [sermon.title, speaker, ...sermon.scriptures.map(scriptureLabel)].join(" · ").toLowerCase();
  return haystack.includes(words);
}

function statusMatches(sermon: StoredSermon, filter: SermonStatusFilter, missing: number): boolean {
  if (filter === "all") return true;
  if (filter === "missing") return missing > 0;
  return sermon.status === filter;
}

// Reads and checks the editor's fields. Unknown speakers, categories or passages are refused, as the API would.
function readSermonInput(body: unknown, state: AdminState, now: Date, existing?: StoredSermon): { value: Omit<StoredSermon, "id" | "updatedAt" | "updatedBy"> } | { error: MockResponse } {
  const details: Record<string, string[]> = {};
  const title = textField(body, "title");
  if (!title) details.title = ["can't be blank"];
  else if (title.length > TITLE_MAX) details.title = [`should be at most ${TITLE_MAX} character(s)`];

  const speakerId = textField(body, "speakerId") || null;
  if (speakerId && !state.speakers.some((s) => s.id === speakerId)) details.speakerId = ["is not a speaker"];

  const categoryIds = [...new Set(ids(field(body, "categoryIds")))];
  if (categoryIds.some((id) => !state.categories.some((c) => c.id === id))) details.categoryIds = ["includes an unknown category"];

  const description = textField(body, "description");
  if (description.length > DESCRIPTION_MAX) details.description = [`should be at most ${DESCRIPTION_MAX} character(s)`];

  const rawScriptures = Array.isArray(field(body, "scriptures")) ? (field(body, "scriptures") as unknown[]) : [];
  const scriptures: AdminScripture[] = [];
  for (const raw of rawScriptures) {
    const book = findBook(textField(raw, "book"));
    const chapter = Number(field(raw, "chapter"));
    const start = field(raw, "startVerse") == null ? undefined : Number(field(raw, "startVerse"));
    const end = field(raw, "endVerse") == null ? undefined : Number(field(raw, "endVerse"));
    const versesOk = (start === undefined || (Number.isInteger(start) && start > 0)) && (end === undefined || (Number.isInteger(end) && start !== undefined && end >= start));
    if (!book || !Number.isInteger(chapter) || chapter < 1 || chapter > book.chapters || !versesOk) {
      details.scriptures = ["includes a passage that isn't in the Bible"];
      break;
    }
    scriptures.push({ book: book.name, chapter, ...(start ? { startVerse: start } : {}), ...(end ? { endVerse: end } : {}) });
  }

  const status = textField(body, "status") as SermonStatus;
  if (!STATUSES.includes(status)) details.status = ["is invalid"];

  const hasAudio = field(body, "hasAudio") === true;
  if (status !== "draft" && !hasAudio) details.audio = ["is needed before a sermon can be published or scheduled"];

  let publishedAt = existing?.publishedAt ?? null;
  if (status === "scheduled") {
    const when = new Date(textField(body, "publishedAt"));
    if (Number.isNaN(when.getTime()) || when <= now) details.publishedAt = ["should be a time in the future"];
    else publishedAt = when.toISOString();
  } else if (status === "published" && (existing?.status !== "published" || !publishedAt)) {
    // Published now (or again after being a draft or scheduled).
    publishedAt = now.toISOString();
  } else if (status === "draft" && existing?.status === "scheduled") {
    publishedAt = null;
  }

  const durationRaw = field(body, "durationSeconds");
  const durationSeconds = typeof durationRaw === "number" && durationRaw > 0 ? Math.round(durationRaw) : null;
  const thumbnailRaw = field(body, "thumbnailUrl");
  const thumbnailUrl = typeof thumbnailRaw === "string" && /^(https:|data:image\/)/.test(thumbnailRaw) ? thumbnailRaw : null;

  if (Object.keys(details).length) return { error: invalid(details) };
  return {
    value: {
      title,
      speakerId,
      categoryIds,
      durationSeconds,
      thumbnailUrl,
      description,
      language: textField(body, "language") || "English",
      source: textField(body, "source"),
      scriptures,
      audioFileName: textField(body, "audioFileName") || null,
      hasAudio,
      status,
      publishedAt,
    },
  };
}

const STATUS_WORDS: Record<SermonStatus, string> = { published: "Published", draft: "Saved as draft", scheduled: "Scheduled" };

export const adminSermonRoutes: MockRoute[] = [
  {
    method: "GET",
    path: "/admin/overview",
    admin: true,
    async handle(_request, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { sermons, categories, speakers } = ctx.state;
      const placeholders = placeholderDescriptions(sermons);
      const all = sermons.map((sermon) => withMissing(sermon, placeholders));
      const noCategory = all.filter((s) => s.missing.includes("category"));
      const groups = await openReportGroups(context, ctx.state);
      const published = all.filter((s) => s.status === "published").sort(byNewest);
      return ok({
        data: {
          publishedCount: published.length,
          speakerCount: speakers.length,
          categoryCount: categories.length,
          attention: {
            noCategory: { count: noCategory.length, examples: noCategory.slice(0, 3).map((s) => s.title) },
            noThumbnail: { count: all.filter((s) => s.missing.includes("thumbnail")).length },
            placeholderDescriptions: { count: all.filter((s) => s.missing.includes("description")).length },
            openReports: { count: groups.length, oldestAt: groups.map((g) => g.firstAt).sort()[0] ?? null },
          },
          recentlyPublished: published.slice(0, 3),
        },
      });
    },
  },
  {
    // ?status=all|published|draft|scheduled|missing (&missing=category|thumbnail|description) &q= (title, speaker or passage) &speaker_id= &category_id= &page= &limit=
    method: "GET",
    path: "/admin/sermons",
    admin: true,
    async handle({ query }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state } = ctx;
      const placeholders = placeholderDescriptions(state.sermons);
      const all = state.sermons.map((sermon) => withMissing(sermon, placeholders)).sort(byNewest);

      const status = (query.get("status") ?? "all") as SermonStatusFilter;
      const missing = query.get("missing") as MissingInfo | null;
      const words = (query.get("q") ?? "").trim().toLowerCase();
      const speakerId = query.get("speaker_id");
      const categoryId = query.get("category_id");
      const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(query.get("limit")) || DEFAULT_PAGE_SIZE));

      const filtered = all.filter(
        (sermon) =>
          statusMatches(sermon, status, sermon.missing.length) &&
          (status !== "missing" || !missing || sermon.missing.includes(missing)) &&
          matchesSearch(sermon, state, words) &&
          (!speakerId || sermon.speakerId === speakerId) &&
          (!categoryId || sermon.categoryIds.includes(categoryId))
      );
      const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
      const page = Math.min(totalPages, Math.max(1, Number(query.get("page")) || 1));
      const counts = Object.fromEntries(
        (["all", "published", "draft", "scheduled", "missing"] as SermonStatusFilter[]).map((filter) => [
          filter,
          all.filter((sermon) => statusMatches(sermon, filter, sermon.missing.length)).length,
        ])
      );
      return ok({
        data: filtered.slice((page - 1) * pageSize, page * pageSize),
        meta: { page, pageSize, total: filtered.length, totalPages, counts },
      });
    },
  },
  {
    method: "POST",
    path: "/admin/sermons/bulk",
    admin: true,
    async handle({ body }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state, adminName } = ctx;
      const action = textField(body, "action");
      const chosen = state.sermons.filter((sermon) => ids(field(body, "ids")).includes(sermon.id));
      if (chosen.length === 0) return fail(400, "bad_request", "Choose at least one sermon.");
      const now = context.now().toISOString();
      let summary: string;

      if (action === "set_category") {
        const category = state.categories.find((c) => c.id === textField(body, "categoryId"));
        if (!category) return fail(400, "bad_request", "Unknown category.");
        // Becomes each sermon's main category; any others stay.
        for (const sermon of chosen) sermon.categoryIds = [category.id, ...sermon.categoryIds.filter((id) => id !== category.id)];
        summary = `Set category to ${category.name}`;
      } else if (action === "change_speaker") {
        const speaker = state.speakers.find((s) => s.id === textField(body, "speakerId"));
        if (!speaker) return fail(400, "bad_request", "Unknown speaker.");
        for (const sermon of chosen) sermon.speakerId = speaker.id;
        summary = `Changed speaker to ${speaker.name}`;
      } else if (action === "unpublish") {
        for (const sermon of chosen) {
          if (sermon.status === "scheduled") sermon.publishedAt = null;
          sermon.status = "draft";
        }
        summary = "Unpublished";
      } else if (action === "publish") {
        const silent = chosen.filter((sermon) => !sermon.hasAudio);
        if (silent.length) return fail(409, "audio_missing", `${silent.length} of these have no audio yet.`);
        for (const sermon of chosen) {
          if (sermon.status !== "published") sermon.publishedAt = now;
          sermon.status = "published";
        }
        summary = "Published";
      } else {
        return fail(400, "bad_request", "Unknown action.");
      }

      for (const sermon of chosen) {
        sermon.updatedAt = now;
        sermon.updatedBy = adminName;
      }
      logAction(state, context, adminName, summary, chosen.length === 1 ? chosen[0].title : `${chosen.length} sermons`);
      await saveAdminState(context.store, state);
      return ok({ data: { updated: chosen.length } });
    },
  },
  {
    method: "GET",
    path: "/admin/sermons/:id",
    admin: true,
    async handle({ params }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const sermon = ctx.state.sermons.find((s) => s.id === params.id);
      return sermon ? ok({ data: withMissing(sermon, placeholderDescriptions(ctx.state.sermons)) }) : fail(404, "not_found");
    },
  },
  {
    method: "POST",
    path: "/admin/sermons",
    admin: true,
    async handle({ body }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state, adminName } = ctx;
      const input = readSermonInput(body, state, context.now());
      if ("error" in input) return input.error;
      const sermon: StoredSermon = { id: crypto.randomUUID(), ...input.value, updatedAt: context.now().toISOString(), updatedBy: adminName };
      state.sermons.push(sermon);
      logAction(state, context, adminName, sermon.status === "draft" ? "Created draft" : `Uploaded and ${STATUS_WORDS[sermon.status].toLowerCase()}`, sermon.title);
      await saveAdminState(context.store, state);
      return ok({ data: withMissing(sermon, placeholderDescriptions(state.sermons)) }, 201);
    },
  },
  {
    method: "PATCH",
    path: "/admin/sermons/:id",
    admin: true,
    async handle({ params, body }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state, adminName } = ctx;
      const sermon = state.sermons.find((s) => s.id === params.id);
      if (!sermon) return fail(404, "not_found");
      const input = readSermonInput(body, state, context.now(), sermon);
      if ("error" in input) return input.error;
      const statusChanged = input.value.status !== sermon.status;
      Object.assign(sermon, input.value, { updatedAt: context.now().toISOString(), updatedBy: adminName });
      logAction(state, context, adminName, statusChanged ? STATUS_WORDS[sermon.status] : "Edited", sermon.title);
      await saveAdminState(context.store, state);
      return ok({ data: withMissing(sermon, placeholderDescriptions(state.sermons)) });
    },
  },
  {
    method: "DELETE",
    path: "/admin/sermons/:id",
    admin: true,
    async handle({ params }, context) {
      const ctx = await adminContext(context);
      if (!ctx) return catalogueUnavailable();
      const { state, adminName } = ctx;
      const sermon = state.sermons.find((s) => s.id === params.id);
      if (!sermon) return fail(404, "not_found");
      state.sermons = state.sermons.filter((s) => s.id !== sermon.id);
      // Nothing on Home may point at it any more.
      state.curation.picks = state.curation.picks.filter((id) => id !== sermon.id);
      if (state.curation.lead.sermonId === sermon.id) state.curation.lead = { mode: "newest", sermonId: null, until: null };
      logAction(state, context, adminName, "Deleted sermon", sermon.title);
      await saveAdminState(context.store, state);
      return noContent();
    },
  },
];
