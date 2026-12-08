// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import type { AdminSermon, AdminSermonInput, ReportGroup } from "@/features/admin/types";
import { DEMO_ADMIN } from "../../demoAccount";
import { records } from "../../records";
import { handleMockRequest, type IncomingMockRequest } from "../../router";
import { seedIfEmpty } from "../../seed";
import { createMemoryStore, type MockStore } from "../../store";
import { resolveAdminId } from "./auth";
import { seedAdminState, type Catalogue, type StoredSermon } from "./state";

const NOW = new Date("2026-12-07T12:00:00Z");
const PLACEHOLDER = "Sermon audio listing. Details to follow.";

const sermon = (id: string, title: string, extra: Partial<StoredSermon> = {}): StoredSermon => ({
  id,
  title,
  speakerId: "spk_rc",
  categoryIds: ["cat_faith"],
  durationSeconds: 1500,
  thumbnailUrl: null,
  description: PLACEHOLDER,
  language: "English",
  source: "",
  scriptures: [],
  audioFileName: null,
  hasAudio: true,
  status: "published",
  publishedAt: "2026-11-23T09:00:00Z",
  updatedAt: "2026-11-23T09:00:00Z",
  updatedBy: null,
  ...extra,
});

// A small stand-in for the live catalogue, so tests never reach the API.
const CATALOGUE: Catalogue = {
  categories: [
    { id: "cat_faith", name: "Faith & Trust", slug: "faith-and-trust", description: "" },
    { id: "cat_prayer", name: "Prayer & Worship", slug: "prayer-and-worship", description: "" },
    { id: "cat_lead", name: "Leadership", slug: "leadership", description: "" },
  ],
  speakers: [
    { id: "spk_rc", name: "R.C. Sproul", bio: "", imageUrl: null },
    { id: "spk_ab", name: "Dr Allan Brown", bio: "", imageUrl: null },
    { id: "spk_ab2", name: "Allan Brown", bio: "Duplicate", imageUrl: null },
  ],
  sermons: [
    sermon("s1", "The Baptism of Jesus", { scriptures: [{ book: "Matthew", chapter: 3, startVerse: 13, endVerse: 17 }] }),
    sermon("s2", "Hope", { categoryIds: [], speakerId: "spk_ab", publishedAt: "2026-11-24T09:00:00Z" }),
    sermon("s3", "Private Piety", { thumbnailUrl: "https://example.com/art.jpg", description: "A real description." }),
    sermon("s4", "Leading Well", { categoryIds: ["cat_lead"], speakerId: "spk_ab2" }),
  ],
};

let store: MockStore;
let token: string | null;

async function call(method: string, url: string, extra: Omit<IncomingMockRequest, "method" | "url"> = {}) {
  const adminId = token ? await resolveAdminId(store, token) : null;
  return handleMockRequest({ method, url, ...extra }, { db: records(store), store, userId: null, adminId, adminToken: token, now: () => NOW });
}

async function signIn() {
  const response = await call("POST", "/admin/auth/login", { body: { email: DEMO_ADMIN.email, password: DEMO_ADMIN.password } });
  token = (response.data as { data: { accessToken: string } }).data.accessToken;
}

const input = (overrides: Partial<AdminSermonInput> = {}): AdminSermonInput => ({
  title: "New Sermon",
  speakerId: "spk_rc",
  categoryIds: ["cat_faith"],
  durationSeconds: 600,
  thumbnailUrl: null,
  description: "",
  language: "English",
  source: "",
  scriptures: [],
  audioFileName: "new.mp3",
  hasAudio: true,
  status: "draft",
  publishedAt: null,
  ...overrides,
});

beforeEach(async () => {
  store = createMemoryStore();
  token = null;
  await seedIfEmpty(store, NOW);
  await seedAdminState(store, CATALOGUE, NOW);
});

describe("admin auth", () => {
  it("answers 401 to everything until an admin signs in, and again after signing out", async () => {
    expect((await call("GET", "/admin/overview")).status).toBe(401);
    expect((await call("POST", "/admin/auth/login", { body: { email: DEMO_ADMIN.email, password: "wrong" } })).status).toBe(401);

    await signIn();
    expect(await call("GET", "/admin/auth/me")).toMatchObject({ status: 200, data: { data: { email: DEMO_ADMIN.email, role: "admin" } } });

    expect((await call("POST", "/admin/auth/logout")).status).toBe(204);
    expect((await call("GET", "/admin/auth/me")).status).toBe(401);
  });

  it("doesn't let a listener session in", async () => {
    const db = records(store);
    const response = await handleMockRequest(
      { method: "GET", url: "/admin/overview" },
      { db, store, userId: "user_demo_ada", adminId: null, now: () => NOW }
    );
    expect(response.status).toBe(401);
  });
});

describe("admin sermons", () => {
  beforeEach(signIn);

  const list = async (query = "") => (await call("GET", `/admin/sermons${query}`)).data as { data: AdminSermon[]; meta: { total: number; counts: Record<string, number> } };

  it("flags what's missing, treating a description shared by several sermons as a placeholder", async () => {
    const { data, meta } = await list();
    const hope = data.find((s) => s.id === "s2")!;
    expect(hope.missing).toEqual(["category", "thumbnail", "description"]);
    expect(data.find((s) => s.id === "s3")!.missing).toEqual([]);
    expect(meta.counts).toMatchObject({ all: 4, published: 4, draft: 0, missing: 3 });
  });

  it("filters by status, missing info, speaker and words in the title or passage", async () => {
    expect((await list("?status=missing&missing=category")).data.map((s) => s.id)).toEqual(["s2"]);
    expect((await list("?speaker_id=spk_ab")).data.map((s) => s.id)).toEqual(["s2"]);
    expect((await list("?q=matthew%203")).data.map((s) => s.id)).toEqual(["s1"]);
    expect((await list("?q=sproul")).meta.total).toBe(2);
  });

  it("creates a draft, refuses to publish without audio, and schedules only for the future", async () => {
    const created = await call("POST", "/admin/sermons", { body: input() });
    expect(created).toMatchObject({ status: 201, data: { data: { status: "draft", publishedAt: null } } });

    const silent = await call("POST", "/admin/sermons", { body: input({ status: "published", hasAudio: false, audioFileName: null }) });
    expect(silent).toMatchObject({ status: 422, data: { error: { code: "validation_error", details: { audio: expect.any(Array) } } } });

    const past = await call("POST", "/admin/sermons", { body: input({ status: "scheduled", publishedAt: "2026-01-01T00:00:00Z" }) });
    expect(past.status).toBe(422);
    const future = await call("POST", "/admin/sermons", { body: input({ status: "scheduled", publishedAt: "2026-12-25T07:00:00Z" }) });
    expect(future).toMatchObject({ status: 201, data: { data: { status: "scheduled", publishedAt: "2026-12-25T07:00:00.000Z" } } });
  });

  it("refuses passages that aren't in the Bible", async () => {
    const bad = await call("POST", "/admin/sermons", { body: input({ scriptures: [{ book: "Matthew", chapter: 29 }] }) });
    expect(bad).toMatchObject({ status: 422, data: { error: { details: { scriptures: expect.any(Array) } } } });
    const good = await call("POST", "/admin/sermons", { body: input({ scriptures: [{ book: "psalm", chapter: 23, startVerse: 1, endVerse: 3 }] }) });
    expect((good.data as { data: AdminSermon }).data.scriptures).toEqual([{ book: "Psalms", chapter: 23, startVerse: 1, endVerse: 3 }]);
  });

  it("sets a category on several sermons at once, and unpublishes them", async () => {
    await call("POST", "/admin/sermons/bulk", { body: { action: "set_category", ids: ["s1", "s2"], categoryId: "cat_prayer" } });
    expect((await list("?category_id=cat_prayer")).data.map((s) => s.id).sort()).toEqual(["s1", "s2"]);
    // The new one is the main category; the old one stays.
    expect((await list()).data.find((s) => s.id === "s1")!.categoryIds).toEqual(["cat_prayer", "cat_faith"]);

    await call("POST", "/admin/sermons/bulk", { body: { action: "unpublish", ids: ["s1"] } });
    expect((await list("?status=draft")).data.map((s) => s.id)).toEqual(["s1"]);
  });

  it("deletes a sermon and takes it off Home", async () => {
    await call("PUT", "/admin/curation", { body: { lead: { mode: "pick", sermonId: "s3", until: null }, picks: ["s3", "s1"], verses: [] } });
    expect((await call("DELETE", "/admin/sermons/s3")).status).toBe(204);
    expect((await call("GET", "/admin/curation")).data).toEqual({ data: { lead: { mode: "newest", sermonId: null, until: null }, picks: ["s1"], verses: [] } });
  });

  it("records each change in History, newest first", async () => {
    await call("PATCH", "/admin/sermons/s2", { body: input({ title: "Hope Renewed", status: "published" }) });
    await call("POST", "/admin/sermons/bulk", { body: { action: "unpublish", ids: ["s2"] } });
    const history = (await call("GET", "/admin/history")).data as { data: { action: string; target: string; adminName: string }[] };
    expect(history.data.slice(0, 2)).toMatchObject([
      { action: "Unpublished", target: "Hope Renewed", adminName: DEMO_ADMIN.fullName },
      { action: "Edited", target: "Hope Renewed" },
    ]);
  });
});

describe("admin categories and speakers", () => {
  beforeEach(signIn);

  it("won't remove a category that still has sermons until they have somewhere to go", async () => {
    expect((await call("DELETE", "/admin/categories/cat_lead")).status).toBe(409);
    expect((await call("DELETE", "/admin/categories/cat_lead", { params: { move_to: "cat_faith" } })).status).toBe(204);
    const categories = (await call("GET", "/admin/categories")).data as { data: { id: string; sermonCount: number }[] };
    expect(categories.data.map((c) => c.id)).toEqual(["cat_faith", "cat_prayer"]);
    expect(categories.data[0].sermonCount).toBe(3);
  });

  it("reorders categories only when every one is sent", async () => {
    expect((await call("PUT", "/admin/categories/order", { body: { ids: ["cat_prayer"] } })).status).toBe(400);
    await call("PUT", "/admin/categories/order", { body: { ids: ["cat_lead", "cat_prayer", "cat_faith"] } });
    expect(((await call("GET", "/admin/categories")).data as { data: { id: string }[] }).data.map((c) => c.id)).toEqual(["cat_lead", "cat_prayer", "cat_faith"]);
  });

  it("refuses a duplicate category name, case ignored", async () => {
    const response = await call("POST", "/admin/categories", { body: { name: "faith & trust", description: "" } });
    expect(response).toMatchObject({ status: 422, data: { error: { details: { name: ["is already used"] } } } });
  });

  it("merges a duplicate speaker into the one kept", async () => {
    const merged = await call("POST", "/admin/speakers/merge", { body: { fromId: "spk_ab2", intoId: "spk_ab" } });
    expect(merged).toMatchObject({ status: 200, data: { data: { id: "spk_ab", sermonCount: 2, bio: "Duplicate" } } });
    const speakers = (await call("GET", "/admin/speakers")).data as { data: { id: string }[] };
    expect(speakers.data.map((s) => s.id)).toEqual(["spk_rc", "spk_ab"]);
  });
});

describe("admin curation", () => {
  beforeEach(signIn);

  it("keeps published sermons and real verses only", async () => {
    await call("POST", "/admin/sermons/bulk", { body: { action: "unpublish", ids: ["s4"] } });
    const save = (body: unknown) => call("PUT", "/admin/curation", { body });
    expect((await save({ lead: { mode: "pick", sermonId: "s4" }, picks: [], verses: [] })).status).toBe(422);
    expect((await save({ lead: { mode: "newest" }, picks: [], verses: [{ date: "2026-12-08", reference: "Hezekiah 3:1" }] })).status).toBe(422);

    const saved = await save({
      lead: { mode: "pick", sermonId: "s1", until: "2026-12-31" },
      picks: ["s3", "s2", "s3"],
      verses: [
        { date: "2026-12-09", reference: "John 3:16" },
        { date: "2026-12-08", reference: "Psalm 23:1" },
      ],
    });
    expect(saved).toMatchObject({
      status: 200,
      data: {
        data: {
          lead: { mode: "pick", sermonId: "s1", until: "2026-12-31" },
          picks: ["s3", "s2"],
          verses: [
            { date: "2026-12-08", reference: "Psalm 23:1" },
            { date: "2026-12-09", reference: "John 3:16" },
          ],
        },
      },
    });
  });
});

describe("admin users and reports", () => {
  beforeEach(signIn);

  it("lists listeners with their status, and acts on an account", async () => {
    const users = (await call("GET", "/admin/users?status=unverified")).data as { data: { id: string; status: string }[]; meta: { counts: Record<string, number> } };
    expect(users.data.map((u) => u.id)).toEqual(["user_example_grace"]);
    expect(users.meta.counts).toMatchObject({ all: 5, deactivated: 1 });

    expect((await call("POST", "/admin/users/user_example_david/actions", { body: { action: "resend_verification" } })).status).toBe(409);
    const deactivated = await call("POST", "/admin/users/user_example_david/actions", { body: { action: "deactivate" } });
    expect(deactivated).toMatchObject({ data: { data: { status: "deactivated", deviceCount: 0 } } });
  });

  it("pages the listeners, newest first", async () => {
    type Page = { data: { id: string }[]; meta: { page: number; pageSize: number; total: number; totalPages: number } };
    const first = (await call("GET", "/admin/users?limit=2")).data as Page;
    expect(first.meta).toMatchObject({ page: 1, pageSize: 2, total: 5, totalPages: 3 });
    expect(first.data.map((u) => u.id)).toEqual(["user_example_grace", "user_example_david"]);
    const last = (await call("GET", "/admin/users?limit=2&page=3")).data as Page;
    expect(last.data).toHaveLength(1);
    // A page past the end gives the last one, not an empty list.
    expect(((await call("GET", "/admin/users?limit=2&page=9")).data as Page).meta.page).toBe(3);
  });

  it("never shows a listener's notes or what they listened to", async () => {
    const users = (await call("GET", "/admin/users")).data as { data: Record<string, unknown>[] };
    for (const user of users.data) expect(Object.keys(user).sort()).toEqual(["deviceCount", "email", "fullName", "id", "joinedAt", "lastActiveAt", "savedCount", "status"]);
  });

  it("groups reports about the same sermon and reason, and resolves the group", async () => {
    const open = (await call("GET", "/admin/reports?status=open")).data as { data: ReportGroup[]; meta: { counts: Record<string, number> } };
    const hope = open.data.find((g) => g.sermon?.id === "s2")!;
    expect(hope.reports).toHaveLength(2);
    expect(open.meta.counts.open).toBe(open.data.length);

    await call("POST", "/admin/reports/status", { body: { reportIds: hope.reports.map((r) => r.id), status: "resolved" } });
    const resolved = (await call("GET", "/admin/reports?status=resolved")).data as { data: ReportGroup[] };
    expect(resolved.data.map((g) => g.sermon?.id)).toEqual(["s2"]);
    expect(((await call("GET", "/admin/overview")).data as { data: { attention: { openReports: { count: number } } } }).data.attention.openReports.count).toBe(open.data.length - 1);
  });
});
