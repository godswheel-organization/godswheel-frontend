// @vitest-environment node
// (jsdom's AbortSignal isn't accepted by Node's Request, which fetchBaseQuery builds.)
import { configureStore } from "@reduxjs/toolkit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { libraryVersion } from "../lib/libraryVersion";
import { adminApi, isAdminLiveEndpoint } from "./adminApi";

// The admin session lives in localStorage and a cookie; here it's just a token the test sets.
const session = vi.hoisted(() => ({ token: null as string | null, saved: [] as unknown[], cleared: 0 }));
vi.mock("../lib/adminSession", () => ({
  getAdminAccessToken: () => session.token,
  saveAdminSession: (token: string, admin: unknown) => {
    session.token = token;
    session.saved.push(admin);
  },
  clearAdminSession: () => {
    session.token = null;
    session.cleared += 1;
  },
}));

// A whole chapter is sent as a verse range; its length comes from the app's Bible text.
vi.mock("../lib/chapterLength", () => ({ chapterLength: async () => 6 }));

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const page = <T,>(data: T[], hasNextPage = false) => ({
  success: true,
  data,
  meta: { page: 1, limit: 100, totalEntries: data.length, totalPages: 1, hasNextPage, hasPrevPage: false },
});
// A report as GET /admin/sermon-reports answers it (the API camelizes its keys).
const apiReport = {
  id: "r-1",
  description: "Wrong information: The passage is Romans 8, not 9.",
  status: "pending",
  insertedAt: "2026-12-10T09:00:00Z",
  updatedAt: "2026-12-10T09:00:00Z",
  sermon: { id: "x-1", title: "Hope", slug: "hope" },
  user: { id: "u-1", fullName: "Grace Listener", email: "grace@example.com" },
};
const apiAdmin = { id: "a-1", email: "admin@example.com", full_name: "Ada Admin", is_admin: true, email_verified: true };

const newStore = () =>
  configureStore({
    reducer: { [adminApi.reducerPath]: adminApi.reducer },
    middleware: (getDefault) => getDefault().concat(adminApi.middleware),
  });

// Answers each request by "METHOD /path?query" (the API base's /v1 left off).
function serve(routes: Record<string, (request: Request) => Response | Promise<Response>>) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(request.url);
    const key = `${request.method} ${url.pathname.replace(/^\/v1/, "")}${url.search}`;
    const route = routes[key] ?? routes[`${request.method} ${url.pathname.replace(/^\/v1/, "")}`];
    if (!route) throw new Error(`Unexpected request: ${key}`);
    return route(request);
  });
}

describe("adminApi against the live API", () => {
  beforeEach(() => {
    session.token = "t-1";
    session.saved = [];
    session.cleared = 0;
  });
  afterEach(() => vi.unstubAllGlobals());

  it("knows which admin calls are live", () => {
    expect(isAdminLiveEndpoint({ url: "/admin/auth/login", method: "POST" })).toBe(true);
    expect(isAdminLiveEndpoint("/categories/c-1/sermon-count")).toBe(true);
    expect(isAdminLiveEndpoint({ url: "/admin/speakers/s-1", method: "DELETE" })).toBe(true);
    expect(isAdminLiveEndpoint("/admin/sermons?page=1")).toBe(false);
    expect(isAdminLiveEndpoint({ url: "/admin/speakers/merge", method: "POST" })).toBe(false);
    expect(isAdminLiveEndpoint({ url: "/admin/sermons/x-1", method: "PATCH" })).toBe(true);
    expect(isAdminLiveEndpoint({ url: "/admin/sermons/uploads/u-1/audio", method: "POST" })).toBe(true);
    expect(isAdminLiveEndpoint({ url: "/admin/sermons/bulk", method: "DELETE" })).toBe(true);
    expect(isAdminLiveEndpoint("/admin/dashboard/overview")).toBe(true);
    expect(isAdminLiveEndpoint("/admin/dashboard/listening-activity?period=this_week")).toBe(true);
    expect(isAdminLiveEndpoint("/admin/sermon-reports?status=pending")).toBe(true);
    expect(isAdminLiveEndpoint("/admin/sermon-reports/r-1")).toBe(true);
    expect(isAdminLiveEndpoint({ url: "/admin/sermon-reports/r-1", method: "PATCH" })).toBe(true);
    expect(isAdminLiveEndpoint({ url: "/admin/sermon-reports/r-1", method: "DELETE" })).toBe(true);
    expect(isAdminLiveEndpoint("/admin/reports")).toBe(false);
    expect(isAdminLiveEndpoint("/admin/users?status=all")).toBe(true);
    expect(isAdminLiveEndpoint("/admin/users/u-1")).toBe(true);
    expect(isAdminLiveEndpoint("/admin/home-curation")).toBe(true);
    expect(isAdminLiveEndpoint({ url: "/admin/home-curation/draft", method: "PUT" })).toBe(true);
    expect(isAdminLiveEndpoint({ url: "/admin/home-curation/publish", method: "POST" })).toBe(true);
    expect(isAdminLiveEndpoint({ url: "/admin/home-curation/discard", method: "POST" })).toBe(true);
    expect(isAdminLiveEndpoint({ url: "/admin/users/u-1/logout-all", method: "POST" })).toBe(true);
  });

  it("signs in with the API's snake_case admin and saves the session", async () => {
    session.token = null;
    vi.stubGlobal(
      "fetch",
      serve({
        "POST /admin/auth/login": () =>
          json(200, { success: true, data: { access_token: "t-new", token_type: "Bearer", issued_at: "2026-12-09T10:00:00Z", admin: apiAdmin } }),
        "GET /admin/auth/me": () => json(200, { success: true, data: apiAdmin }),
      })
    );
    const admin = await newStore().dispatch(adminApi.endpoints.adminSignIn.initiate({ email: apiAdmin.email, password: "long-enough" })).unwrap();
    expect(admin).toEqual({ id: "a-1", fullName: "Ada Admin", email: "admin@example.com", role: "admin" });
    expect(session.token).toBe("t-new");
  });

  it("also reads a camelCase session, as the listener's sign-in sends", async () => {
    session.token = null;
    vi.stubGlobal(
      "fetch",
      serve({
        "POST /admin/auth/login": () =>
          json(200, { success: true, data: { accessToken: "t-camel", tokenType: "Bearer", admin: { id: "a-1", email: apiAdmin.email, fullName: "Ada Admin" } } }),
        "GET /admin/auth/me": () => json(200, { success: true, data: { id: "a-1", email: apiAdmin.email, fullName: "Ada Admin" } }),
      })
    );
    const admin = await newStore().dispatch(adminApi.endpoints.adminSignIn.initiate({ email: apiAdmin.email, password: "long-enough" })).unwrap();
    expect(admin.fullName).toBe("Ada Admin");
    expect(session.token).toBe("t-camel");
  });

  it("says so when a sign-in reply has no session in it, instead of leaving the admin on the form", async () => {
    session.token = null;
    vi.stubGlobal("fetch", serve({ "POST /admin/auth/login": () => json(200, { success: true, data: { message: "ok" } }) }));
    const result = await newStore().dispatch(adminApi.endpoints.adminSignIn.initiate({ email: apiAdmin.email, password: "long-enough" }));
    expect(result.error).toMatchObject({ status: 502, data: { error: { code: "unexpected_session" } } });
    expect(session.token).toBeNull();
  });

  it("refuses the sign-in when the API won't take the new token for the admin side", async () => {
    session.token = null;
    vi.stubGlobal(
      "fetch",
      serve({
        "POST /admin/auth/login": () => json(200, { success: true, data: { access_token: "t-x", admin: apiAdmin } }),
        "GET /admin/auth/me": () => json(403, { success: false, error: { code: "forbidden", message: "Forbidden", details: null } }),
      })
    );
    const result = await newStore().dispatch(adminApi.endpoints.adminSignIn.initiate({ email: apiAdmin.email, password: "long-enough" }));
    expect(result.error).toMatchObject({ status: 403 });
    expect(session.token).toBeNull();
  });

  it("treats a token that isn't an admin's as signed out", async () => {
    vi.stubGlobal("fetch", serve({ "GET /admin/auth/me": () => json(403, { success: false, error: { code: "forbidden", message: "Forbidden", details: null } }) }));
    const result = await newStore().dispatch(adminApi.endpoints.getAdminSession.initiate());
    expect(result.data).toBeNull();
    expect(session.cleared).toBe(1);
  });

  it("lists categories with their sermon counts", async () => {
    vi.stubGlobal(
      "fetch",
      serve({
        "GET /categories?page=1&limit=100": () =>
          json(200, page([{ id: "c-1", name: "Faith & Trust", slug: "faith-trust", description: "About faith." }, { id: "c-2", name: "Prayer", slug: "prayer" }])),
        // The live API answers camelCase, though its docs say snake_case: both are read.
        "GET /categories/c-1/sermon-count": () => json(200, { success: true, data: { categoryId: "c-1", sermonCount: 4 } }),
        "GET /categories/c-2/sermon-count": () => json(200, { success: true, data: { category_id: "c-2", sermon_count: 0 } }),
      })
    );
    const categories = await newStore().dispatch(adminApi.endpoints.getAdminCategories.initiate()).unwrap();
    expect(categories).toEqual([
      { id: "c-1", name: "Faith & Trust", slug: "faith-trust", description: "About faith.", sermonCount: 4 },
      { id: "c-2", name: "Prayer", slug: "prayer", description: "", sermonCount: 0 },
    ]);
  });

  it("lists speakers, counting each one's sermons", async () => {
    const fetch = serve({
      "GET /speakers?page=1&limit=100": () => json(200, page([{ id: "s-1", name: "R.C. Sproul", bio: null, imageUrl: null, affiliation: null }])),
      "GET /sermons?speaker_id=s-1&page=1&limit=1": () => json(200, { ...page([{}]), meta: { ...page([]).meta, totalEntries: 12 } }),
    });
    vi.stubGlobal("fetch", fetch);
    const speakers = await newStore().dispatch(adminApi.endpoints.getAdminSpeakers.initiate()).unwrap();
    expect(speakers).toEqual([{ id: "s-1", name: "R.C. Sproul", bio: "", imageUrl: null, sermonCount: 12 }]);
    // With the admin's token, so drafts and scheduled sermons count too.
    const [input] = fetch.mock.calls[1] as [Request];
    expect(input.headers.get("Authorization")).toBe("Bearer t-1");
  });

  it("creates a speaker in one call and tells the mock its copy is out of date", async () => {
    let sent: unknown;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: Request) => {
        sent = await input.json();
        return json(201, { success: true, data: { id: "s-2", name: "John Luke", bio: "Pastor." } });
      })
    );
    const before = libraryVersion();
    const speaker = await newStore()
      .dispatch(adminApi.endpoints.createSpeaker.initiate({ name: "John Luke", bio: "Pastor.", imageUrl: null }))
      .unwrap();
    expect(sent).toEqual({ name: "John Luke", bio: "Pastor." });
    expect(speaker).toEqual({ id: "s-2", name: "John Luke", bio: "Pastor.", imageUrl: null, sermonCount: 0 });
    expect(libraryVersion()).toBe(before + 1);
  });

  it("passes on the API's refusal to remove a category that still has sermons", async () => {
    vi.stubGlobal(
      "fetch",
      serve({ "DELETE /admin/categories/c-1": () => json(409, { success: false, error: { code: "category_in_use", message: "Category has sermons.", details: null } }) })
    );
    const before = libraryVersion();
    const result = await newStore().dispatch(adminApi.endpoints.removeCategory.initiate("c-1"));
    expect(result.error).toMatchObject({ status: 409 });
    expect(libraryVersion()).toBe(before);
  });

  describe("sermons", () => {
    const summary = {
      id: "x-1",
      title: "The Lord Is My Shepherd",
      status: "draft",
      slug: "the-lord-is-my-shepherd",
      speaker: { id: "s-1", name: "R.C. Sproul", affiliation: null },
      categories: [],
      durationSeconds: null,
      publishedAt: null,
      thumbnailUrl: null,
    };
    const full = {
      ...summary,
      categories: [{ id: "c-2", name: "Prayer", slug: "prayer" }, { id: "c-1", name: "Faith", slug: "faith" }],
      description: "On Psalm 23.",
      language: "English",
      source: null,
      audioUrl: "https://example.com/a.mp3",
      scriptures: [{ id: "p-1", book: "Psalm", chapter: 23, startVerse: 1, endVerse: 6, reference: "Psalm 23:1-6" }],
    };
    const total = (n: number) => () => json(200, { ...page([]), meta: { ...page([]).meta, totalEntries: n } });
    const counts = {
      "GET /sermons?page=1&limit=1": total(7),
      "GET /sermons?page=1&limit=1&status=published": total(5),
      "GET /sermons?page=1&limit=1&status=draft": total(1),
      "GET /sermons?page=1&limit=1&status=scheduled": total(1),
    };

    it("lists a page with the status counts, sending a typed passage to the scripture filter", async () => {
      vi.stubGlobal(
        "fetch",
        serve({
          ...counts,
          "GET /sermons?page=1&limit=20&sort=newest&status=draft&scripture=Psalm+23": () => json(200, page([summary])),
        })
      );
      const result = await newStore().dispatch(adminApi.endpoints.getAdminSermons.initiate({ status: "draft", q: "Psalms 23" })).unwrap();
      expect(result.counts).toEqual({ all: 7, published: 5, draft: 1, scheduled: 1, missing: 0 });
      expect(result.items).toHaveLength(1);
      expect(result.items[0]).toMatchObject({ id: "x-1", speakerId: "s-1", categoryIds: [], status: "draft", hasAudio: true, missing: ["category"] });
    });

    it("reads a sermon, turning the API's book names back into the reader's", async () => {
      vi.stubGlobal("fetch", serve({ "GET /sermons/x-1": () => json(200, { success: true, data: full }) }));
      const sermon = await newStore().dispatch(adminApi.endpoints.getAdminSermon.initiate("x-1")).unwrap();
      expect(sermon).toMatchObject({ categoryIds: ["c-2", "c-1"], description: "On Psalm 23.", source: "", scriptures: [{ book: "Psalms", chapter: 23, startVerse: 1, endVerse: 6 }] });
      // No thumbnail is fine: it's optional.
      expect(sermon.missing).toEqual([]);
    });

    it("uploads a sermon: declares it, sends the recording, then finalizes", async () => {
      const sent: Record<string, unknown> = {};
      vi.stubGlobal(
        "fetch",
        serve({
          "POST /admin/sermons/uploads": async (request) => {
            sent.declared = await request.json();
            return json(201, { success: true, data: { upload_id: "u-1" } });
          },
          "POST /admin/sermons/uploads/u-1/audio": async (request) => {
            const file = (await request.formData()).get("file") as File;
            sent.audio = file.name;
            return json(200, { success: true, data: {} });
          },
          "POST /admin/sermons/uploads/u-1/finalize": () => json(202, { success: true, data: {} }),
        })
      );
      const audio = new File(["abc"], "shepherd.mp3", { type: "audio/mpeg" });
      const result = await newStore()
        .dispatch(
          adminApi.endpoints.createSermon.initiate({
            input: {
              title: "The Lord Is My Shepherd",
              speakerId: "s-1",
              categoryIds: ["c-1"],
              durationSeconds: 120,
              thumbnailUrl: null,
              description: "On Psalm 23.",
              language: "English",
              source: "",
              scriptures: [{ book: "Psalms", chapter: 23 }, { book: "John", chapter: 10, startVerse: 11 }],
              audioFileName: "shepherd.mp3",
              hasAudio: true,
              status: "scheduled",
              publishedAt: "2026-12-25T16:00:00.000Z",
            },
            audio,
          })
        )
        .unwrap();
      expect(result).toEqual({ uploadId: "u-1" });
      expect(sent.declared).toEqual({
        metadata: { language: "English", speaker: "s-1" },
        sermon: {
          title: "The Lord Is My Shepherd",
          description: "On Psalm 23.",
          categories: ["c-1"],
          publication: "scheduled",
          scheduled_date: "2026-12-25",
          scheduled_time: "04:00 PM",
          scriptures: [
            { book: "Psalm", chapter: 23, start_verse: 1, end_verse: 6 },
            { book: "John", chapter: 10, start_verse: 11, end_verse: 11 },
          ],
          audio: { filename: "shepherd.mp3", content_type: "audio/mpeg", size: 3, duration: 120 },
        },
      });
      expect(sent.audio).toBe("shepherd.mp3");
    });

    it("sends the recording's length in whole seconds with the upload, and nothing after it", async () => {
      const calls: string[] = [];
      let declared: { sermon: { audio: unknown } } | null = null;
      vi.stubGlobal(
        "fetch",
        serve({
          "POST /admin/sermons/uploads": async (request) => {
            calls.push("declare");
            declared = await request.json();
            return json(201, { success: true, data: { upload_id: "u-2" } });
          },
          "POST /admin/sermons/uploads/u-2/audio": () => (calls.push("audio"), json(200, { success: true, data: {} })),
          "POST /admin/sermons/uploads/u-2/finalize": () => (calls.push("finalize"), json(202, { success: true, data: {} })),
        })
      );
      const input = { title: "Grace", speakerId: "s-1", categoryIds: ["c-1"], durationSeconds: 1509.6, thumbnailUrl: null, description: "D", language: "English", source: "", scriptures: [{ book: "John", chapter: 1, startVerse: 1 }], audioFileName: "grace.mp3", hasAudio: true, status: "draft" as const, publishedAt: null };
      await newStore().dispatch(adminApi.endpoints.createSermon.initiate({ input, audio: new File(["abc"], "grace.mp3", { type: "audio/mpeg" }) })).unwrap();
      expect(declared!.sermon.audio).toEqual({ filename: "grace.mp3", content_type: "audio/mpeg", size: 3, duration: 1510 });
      expect(calls).toEqual(["declare", "audio", "finalize"]);
    });

    it("sends the recording straight to the API with the admin's token, its declared type, and its progress", async () => {
      const progress: number[] = [];
      const sent: { url?: string; auth?: string | null; file?: string; type?: string } = {};
      // The browser's upload progress comes from XMLHttpRequest: a stand-in that reports two steps, then answers.
      class FakeRequest {
        status = 0;
        responseText = "";
        upload: { onprogress: ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = { onprogress: null };
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        private headers: Record<string, string> = {};
        open(_method: string, url: string) {
          sent.url = url;
        }
        setRequestHeader(name: string, value: string) {
          this.headers[name] = value;
        }
        send(form: FormData) {
          sent.auth = this.headers.Authorization ?? null;
          sent.file = (form.get("file") as File).name;
          sent.type = (form.get("file") as File).type;
          this.upload.onprogress?.({ lengthComputable: true, loaded: 1, total: 4 });
          this.upload.onprogress?.({ lengthComputable: true, loaded: 3, total: 4 });
          this.status = 200;
          this.responseText = JSON.stringify({ success: true, data: {} });
          this.onload?.();
        }
      }
      vi.stubGlobal("XMLHttpRequest", FakeRequest);
      vi.stubGlobal(
        "fetch",
        serve({
          "POST /admin/sermons/uploads": () => json(201, { success: true, data: { upload_id: "u-3" } }),
          "POST /admin/sermons/uploads/u-3/finalize": () => json(202, { success: true, data: {} }),
        })
      );
      const input = { title: "Grace", speakerId: "s-1", categoryIds: ["c-1"], durationSeconds: 60, thumbnailUrl: null, description: "D", language: "English", source: "", scriptures: [{ book: "John", chapter: 1, startVerse: 1 }], audioFileName: "grace.m4a", hasAudio: true, status: "draft" as const, publishedAt: null };
      // Browsers often call an .m4a "audio/x-m4a"; it was declared as audio/mp4, and the API wants the two to match.
      await newStore()
        .dispatch(adminApi.endpoints.createSermon.initiate({ input, audio: new File(["abcd"], "grace.m4a", { type: "audio/x-m4a" }), onProgress: (fraction) => progress.push(fraction) }))
        .unwrap();
      // Not through this app's /api/v1 forwarding, which passes on only the first 10MB.
      expect(sent).toEqual({ url: "http://localhost:8081/v1/admin/sermons/uploads/u-3/audio", auth: "Bearer t-1", file: "grace.m4a", type: "audio/mp4" });
      expect(progress).toEqual([0.25, 0.75, 1]);
    });

    it("refuses a recording the API won't take, before sending anything", async () => {
      const fetch = serve({});
      vi.stubGlobal("fetch", fetch);
      const audio = new File(["abc"], "talk.ogg", { type: "audio/ogg" });
      const input = { title: "T", speakerId: "s-1", categoryIds: ["c-1"], durationSeconds: null, thumbnailUrl: null, description: "D", language: "English", source: "", scriptures: [], audioFileName: null, hasAudio: true, status: "draft" as const, publishedAt: null };
      const result = await newStore().dispatch(adminApi.endpoints.createSermon.initiate({ input, audio }));
      expect(result.error).toMatchObject({ status: 422, data: { error: { code: "unsupported_audio" } } });
      expect(fetch).not.toHaveBeenCalled();
    });

    it("won't upload a recording whose length couldn't be read", async () => {
      const fetch = serve({});
      vi.stubGlobal("fetch", fetch);
      const audio = new File(["abc"], "talk.mp3", { type: "audio/mpeg" });
      const input = { title: "T", speakerId: "s-1", categoryIds: ["c-1"], durationSeconds: null, thumbnailUrl: null, description: "D", language: "English", source: "", scriptures: [{ book: "John", chapter: 1, startVerse: 1 }], audioFileName: "talk.mp3", hasAudio: true, status: "draft" as const, publishedAt: null };
      const result = await newStore().dispatch(adminApi.endpoints.createSermon.initiate({ input, audio }));
      expect(result.error).toMatchObject({ status: 422, data: { error: { code: "unknown_length" } } });
      expect(fetch).not.toHaveBeenCalled();
    });

    it("saves changes with the API's field names", async () => {
      let sent: unknown;
      vi.stubGlobal(
        "fetch",
        serve({
          "PATCH /admin/sermons/x-1": async (request) => {
            sent = await request.json();
            return json(200, { success: true, data: { ...full, status: "published", publishedAt: "2026-12-09T10:00:00Z" } });
          },
        })
      );
      const sermon = await newStore()
        .dispatch(
          adminApi.endpoints.updateSermon.initiate({
            id: "x-1",
            input: {
              title: "The Lord Is My Shepherd",
              speakerId: "s-1",
              categoryIds: ["c-2", "c-1"],
              durationSeconds: null,
              thumbnailUrl: null,
              description: "On Psalm 23.",
              language: "English",
              source: "Sunday service",
              scriptures: [{ book: "Psalms", chapter: 23, startVerse: 1, endVerse: 6 }],
              audioFileName: null,
              hasAudio: true,
              status: "published",
              publishedAt: null,
            },
          })
        )
        .unwrap();
      expect(sent).toEqual({
        title: "The Lord Is My Shepherd",
        description: "On Psalm 23.",
        source: "Sunday service",
        language: "English",
        speaker_id: "s-1",
        category_ids: ["c-2", "c-1"],
        scriptures: [{ book: "Psalm", chapter: 23, start_verse: 1, end_verse: 6 }],
        publication: "published",
      });
      expect(sermon.status).toBe("published");
    });

    it("leaves categories and passages out of an edit that didn't change them", async () => {
      let sent: Record<string, unknown> = {};
      vi.stubGlobal(
        "fetch",
        serve({
          "PATCH /admin/sermons/x-1": async (request) => {
            sent = await request.json();
            return json(200, { success: true, data: full });
          },
        })
      );
      const categoryIds = ["c-2", "c-1"];
      const scriptures = [{ book: "Psalms", chapter: 23, startVerse: 1, endVerse: 6 }];
      const input = { title: "New title", speakerId: "s-1", categoryIds, durationSeconds: null, thumbnailUrl: null, description: "D", language: "English", source: "", scriptures, audioFileName: null, hasAudio: true, status: "published" as const, publishedAt: null };
      await newStore().dispatch(adminApi.endpoints.updateSermon.initiate({ id: "x-1", input, before: { categoryIds: [...categoryIds], scriptures: [...scriptures], durationSeconds: null } })).unwrap();
      expect(sent.title).toBe("New title");
      expect(sent).not.toHaveProperty("category_ids");
      expect(sent).not.toHaveProperty("scriptures");
    });

    it("deletes a sermon through the bulk delete", async () => {
      let sent: unknown;
      vi.stubGlobal(
        "fetch",
        serve({
          "DELETE /admin/sermons/bulk": async (request) => {
            sent = await request.json();
            return json(200, { success: true, data: { deleted: 1, sermon_ids: ["x-1"] } });
          },
        })
      );
      await newStore().dispatch(adminApi.endpoints.deleteSermon.initiate("x-1")).unwrap();
      expect(sent).toEqual({ sermon_ids: ["x-1"] });
    });

    it("deletes ticked sermons in one request, once each, and says how many went", async () => {
      let sent: unknown;
      vi.stubGlobal(
        "fetch",
        serve({
          "DELETE /admin/sermons/bulk": async (request) => {
            sent = await request.json();
            return json(200, { success: true, data: { deletedCount: 2, deletedIds: ["x-1", "x-2"] } });
          },
        })
      );
      const result = await newStore().dispatch(adminApi.endpoints.deleteSermons.initiate(["x-1", "x-2", "x-1"])).unwrap();
      expect(sent).toEqual({ sermon_ids: ["x-1", "x-2"] });
      expect(result).toEqual({ deleted: 2 });
    });

    it("passes on the API's refusal when a ticked sermon is missing (none are deleted)", async () => {
      vi.stubGlobal(
        "fetch",
        serve({
          "DELETE /admin/sermons/bulk": () =>
            json(404, { success: false, error: { code: "sermon_not_found", message: "One or more sermons were not found. No sermons were deleted.", details: null } }),
        })
      );
      await expect(newStore().dispatch(adminApi.endpoints.deleteSermons.initiate(["x-1", "gone"])).unwrap()).rejects.toMatchObject({ status: 404 });
    });

    it("sets a main category for each ticked sermon, keeping its others", async () => {
      let sent: unknown;
      vi.stubGlobal(
        "fetch",
        serve({
          "GET /sermons/x-1": () => json(200, { success: true, data: full }),
          "PATCH /admin/sermons/x-1": async (request) => {
            sent = await request.json();
            return json(200, { success: true, data: full });
          },
        })
      );
      const result = await newStore().dispatch(adminApi.endpoints.bulkUpdateSermons.initiate({ action: "set_category", ids: ["x-1"], categoryId: "c-1" })).unwrap();
      expect(result).toEqual({ updated: 1 });
      expect(sent).toEqual({ category_ids: ["c-1", "c-2"] });
    });
  });

  describe("dashboard", () => {
    const published = {
      id: "x-9",
      title: "Grace Upon Grace",
      status: "published",
      speaker: { id: "s-1", name: "R.C. Sproul", affiliation: null },
      categories: [{ id: "c-1", name: "Faith", slug: "faith" }],
      durationSeconds: 1800,
      publishedAt: "2026-12-01T10:00:00Z",
      thumbnailUrl: "https://example.com/t.jpg",
    };
    const catalogue = {
      "GET /sermons?page=1&limit=100": () => json(200, page([published])),
      "GET /speakers?page=1&limit=100": () => json(200, page([{ id: "s-1", name: "R.C. Sproul" }])),
      "GET /categories?page=1&limit=100": () => json(200, page([{ id: "c-1", name: "Faith", slug: "faith" }])),
      "GET /admin/sermon-reports?status=pending&page_size=1": () => json(200, { success: true, data: [], meta: { page: 1, pageSize: 1, totalEntries: 0, totalPages: 0 } }),
    };

    it("takes the counts, plays and new listeners from the API's dashboard overview", async () => {
      vi.stubGlobal(
        "fetch",
        serve({
          ...catalogue,
          "GET /admin/dashboard/overview": () =>
            json(200, { success: true, data: { published_sermons: 42, categories: 9, plays_this_week: 1250, new_listeners_this_week: 17 } }),
        })
      );
      const overview = await newStore().dispatch(adminApi.endpoints.getOverview.initiate()).unwrap();
      expect(overview).toMatchObject({ publishedCount: 42, categoryCount: 9, playsThisWeek: 1250, newListenersThisWeek: 17, speakerCount: 1 });
      expect(overview.recentlyPublished.map((sermon) => sermon.id)).toEqual(["x-9"]);
    });

    it("counts the pending reports, with when the oldest was sent", async () => {
      const report = (id: string, insertedAt: string) => ({ ...apiReport, id, insertedAt });
      vi.stubGlobal(
        "fetch",
        serve({
          ...catalogue,
          "GET /admin/dashboard/overview": () => json(200, { success: true, data: {} }),
          "GET /admin/sermon-reports?status=pending&page_size=1": () =>
            json(200, { success: true, data: [report("r-new", "2026-12-10T09:00:00Z")], meta: { page: 1, pageSize: 1, totalEntries: 3, totalPages: 3 } }),
          "GET /admin/sermon-reports?status=pending&page_size=1&page=3": () =>
            json(200, { success: true, data: [report("r-old", "2026-12-01T08:00:00Z")], meta: { page: 3, pageSize: 1, totalEntries: 3, totalPages: 3 } }),
        })
      );
      const overview = await newStore().dispatch(adminApi.endpoints.getOverview.initiate()).unwrap();
      expect(overview.attention.pendingReports).toEqual({ count: 3, oldestAt: "2026-12-01T08:00:00Z" });
    });

    it("still shows the dashboard when the stats fail, with the counts worked out from the catalogue", async () => {
      vi.stubGlobal(
        "fetch",
        serve({ ...catalogue, "GET /admin/dashboard/overview": () => json(500, { success: false, error: { code: "internal", message: "Oops", details: null } }) })
      );
      const overview = await newStore().dispatch(adminApi.endpoints.getOverview.initiate()).unwrap();
      expect(overview).toMatchObject({ publishedCount: 1, categoryCount: 1, playsThisWeek: null, newListenersThisWeek: null });
      expect(overview.attention.pendingReports).toEqual({ count: 0, oldestAt: null });
    });

    it("reads the listening activity for the period asked, completion as a percentage", async () => {
      vi.stubGlobal(
        "fetch",
        serve({
          "GET /admin/dashboard/listening-activity?period=last_30_days": () =>
            json(200, {
              success: true,
              data: {
                period: "last_30_days",
                metrics: { total_plays: 30, total_minutes_listened: 412.5, completion_rate: 0.42 },
                daily_activity: [
                  { date: "2026-12-09", plays: 20, minutes_listened: 300, completion_rate: 55 },
                  { date: "2026-12-08", plays: 10, minutes_listened: 112.5, completion_rate: 0.3 },
                ],
              },
            }),
        })
      );
      const activity = await newStore().dispatch(adminApi.endpoints.getListeningActivity.initiate("last_30_days")).unwrap();
      expect(activity).toEqual({
        period: "last_30_days",
        totalPlays: 30,
        minutesListened: 412.5,
        completionRate: 42,
        days: [
          { date: "2026-12-08", plays: 10, minutesListened: 112.5, completionRate: 30 },
          { date: "2026-12-09", plays: 20, minutesListened: 300, completionRate: 55 },
        ],
      });
    });
  });

  describe("reports", () => {
    const pageMeta = (totalEntries: number) => ({ page: 1, pageSize: 20, totalEntries, totalPages: Math.ceil(totalEntries / 20) });

    it("lists reports for a status, reading the reason the listener app puts first", async () => {
      vi.stubGlobal(
        "fetch",
        serve({
          "GET /admin/sermon-reports?status=pending&page=2&page_size=20": () =>
            json(200, {
              success: true,
              data: [apiReport, { ...apiReport, id: "r-2", description: "The audio is too quiet.", user: null }],
              meta: { page: 2, pageSize: 20, totalEntries: 22, totalPages: 2 },
            }),
        })
      );
      const list = await newStore().dispatch(adminApi.endpoints.getReports.initiate({ status: "pending", page: 2 })).unwrap();
      expect(list).toMatchObject({ page: 2, pageSize: 20, total: 22, totalPages: 2 });
      expect(list.items[0]).toEqual({
        id: "r-1",
        status: "pending",
        reason: "wrong_information",
        details: "The passage is Romans 8, not 9.",
        createdAt: "2026-12-10T09:00:00Z",
        updatedAt: "2026-12-10T09:00:00Z",
        sermon: { id: "x-1", title: "Hope", slug: "hope" },
        reporter: { id: "u-1", name: "Grace Listener", email: "grace@example.com" },
      });
      // A description that doesn't lead with a reason is all details.
      expect(list.items[1]).toMatchObject({ reason: null, details: "The audio is too quiet.", reporter: null });
    });

    it("narrows the list to one sermon", async () => {
      vi.stubGlobal(
        "fetch",
        serve({ "GET /admin/sermon-reports?sermon_id=x-1&page=1&page_size=100": () => json(200, { success: true, data: [apiReport], meta: pageMeta(1) }) })
      );
      const list = await newStore().dispatch(adminApi.endpoints.getReports.initiate({ sermonId: "x-1", pageSize: 100 })).unwrap();
      expect(list.items.map((report) => report.id)).toEqual(["r-1"]);
    });

    it("counts the reports in each status", async () => {
      const totals = { pending: 3, under_review: 1, resolved: 7, dismissed: 0 };
      vi.stubGlobal(
        "fetch",
        serve(
          Object.fromEntries(
            Object.entries(totals).map(([status, total]) => [
              `GET /admin/sermon-reports?status=${status}&page_size=1`,
              () => json(200, { success: true, data: [], meta: { page: 1, pageSize: 1, totalEntries: total, totalPages: total } }),
            ])
          )
        )
      );
      expect(await newStore().dispatch(adminApi.endpoints.getReportCounts.initiate()).unwrap()).toEqual(totals);
    });

    it("reads one report, and changes its status with the API's field name", async () => {
      let sent: unknown;
      let stored = apiReport;
      vi.stubGlobal(
        "fetch",
        serve({
          "GET /admin/sermon-reports/r-1": () => json(200, { success: true, data: stored }),
          "PATCH /admin/sermon-reports/r-1": async (request) => {
            sent = await request.json();
            stored = { ...apiReport, status: "under_review", updatedAt: "2026-12-11T10:00:00Z" };
            return json(200, { success: true, data: stored });
          },
        })
      );
      const store = newStore();
      expect(await store.dispatch(adminApi.endpoints.getReport.initiate("r-1")).unwrap()).toMatchObject({ id: "r-1", status: "pending" });
      const updated = await store.dispatch(adminApi.endpoints.setReportStatus.initiate({ id: "r-1", status: "under_review" })).unwrap();
      expect(sent).toEqual({ status: "under_review" });
      expect(updated).toMatchObject({ status: "under_review", updatedAt: "2026-12-11T10:00:00Z" });
      // The open report shows its new status.
      await vi.waitFor(() => expect(adminApi.endpoints.getReport.select("r-1")(store.getState()).data?.status).toBe("under_review"));
    });

    it("deletes a report, and refreshes the lists without asking for the deleted report again", async () => {
      const asked: string[] = [];
      let listed = [apiReport];
      vi.stubGlobal(
        "fetch",
        serve({
          "GET /admin/sermon-reports?status=pending&page=1&page_size=20": () => {
            asked.push("list");
            return json(200, { success: true, data: listed, meta: pageMeta(listed.length) });
          },
          "GET /admin/sermon-reports/r-1": () => {
            asked.push("one");
            return json(200, { success: true, data: apiReport });
          },
          "DELETE /admin/sermon-reports/r-1": () => {
            asked.push("delete");
            listed = [];
            return json(200, { success: true, data: { message: "Report deleted successfully." } });
          },
        })
      );
      const store = newStore();
      store.dispatch(adminApi.endpoints.getReports.initiate({ status: "pending" }));
      store.dispatch(adminApi.endpoints.getReport.initiate("r-1"));
      await vi.waitFor(() => expect(asked).toEqual(expect.arrayContaining(["list", "one"])));
      asked.length = 0;

      await store.dispatch(adminApi.endpoints.deleteReport.initiate("r-1")).unwrap();
      await vi.waitFor(() => expect(adminApi.endpoints.getReports.select({ status: "pending" })(store.getState()).data?.items).toEqual([]));
      expect(asked).toEqual(["delete", "list"]);
    });
  });

  describe("listener accounts", () => {
    const apiListener = {
      id: "u-1",
      fullName: "Grace Example",
      email: "grace@example.com",
      emailVerified: true,
      emailVerifiedAt: "2026-12-02T10:00:00Z",
      status: "verified",
      deactivatedAt: null,
      joinedAt: "2026-12-01T09:00:00Z",
      lastActiveAt: null,
      lastSignedInAt: "2026-12-10T08:00:00Z",
      signedInDevices: 2,
      savedSermons: 5,
    };
    const graceListener = {
      id: "u-1",
      fullName: "Grace Example",
      email: "grace@example.com",
      status: "verified",
      joinedAt: "2026-12-01T09:00:00Z",
      emailVerifiedAt: "2026-12-02T10:00:00Z",
      deactivatedAt: null,
      lastActiveAt: null,
      lastSignedInAt: "2026-12-10T08:00:00Z",
      savedCount: 5,
      deviceCount: 2,
    };

    it("lists accounts with the API's search, status and page size, and its counts", async () => {
      vi.stubGlobal(
        "fetch",
        serve({
          "GET /admin/users?status=verified&page=2&page_size=10&search=grace": () =>
            json(200, {
              success: true,
              data: {
                users: [apiListener],
                counts: { all: 12, verified: 9, unverified: 2, deactivated: 1 },
                pagination: { page: 2, pageSize: 10, total: 11, totalPages: 2 },
              },
            }),
        })
      );
      const list = await newStore().dispatch(adminApi.endpoints.getListeners.initiate({ q: " grace ", status: "verified", page: 2 })).unwrap();
      expect(list).toEqual({
        items: [graceListener],
        page: 2,
        pageSize: 10,
        total: 11,
        totalPages: 2,
        counts: { all: 12, verified: 9, unverified: 2, deactivated: 1 },
      });
    });

    it("reads one account's details", async () => {
      vi.stubGlobal("fetch", serve({ "GET /admin/users/u-1": () => json(200, { success: true, data: { ...apiListener, signedInDevices: 3 } }) }));
      expect(await newStore().dispatch(adminApi.endpoints.getListener.initiate("u-1")).unwrap()).toEqual({ ...graceListener, deviceCount: 3 });
    });

    it("sends each action to its own endpoint", async () => {
      const asked: string[] = [];
      const done = (request: Request) => {
        asked.push(new URL(request.url).pathname.replace(/^\/v1/, ""));
        return json(200, { success: true, data: { message: "Done." } });
      };
      vi.stubGlobal(
        "fetch",
        serve({
          "POST /admin/users/u-1/resend-verification": done,
          "POST /admin/users/u-1/logout-all": done,
          "POST /admin/users/u-1/deactivate": done,
          "POST /admin/users/u-1/reactivate": done,
        })
      );
      const store = newStore();
      for (const action of ["resend_verification", "sign_out_everywhere", "deactivate", "reactivate"] as const) {
        await store.dispatch(adminApi.endpoints.listenerAction.initiate({ id: "u-1", action })).unwrap();
      }
      expect(asked).toEqual([
        "/admin/users/u-1/resend-verification",
        "/admin/users/u-1/logout-all",
        "/admin/users/u-1/deactivate",
        "/admin/users/u-1/reactivate",
      ]);
    });

    it("passes on the API's refusal, e.g. a resend too soon", async () => {
      vi.stubGlobal(
        "fetch",
        serve({
          "POST /admin/users/u-1/resend-verification": () =>
            json(429, { success: false, error: { code: "verification_resend_rate_limited", message: "Please wait before sending another email.", details: null } }),
        })
      );
      await expect(
        newStore().dispatch(adminApi.endpoints.listenerAction.initiate({ id: "u-1", action: "resend_verification" })).unwrap()
      ).rejects.toMatchObject({ status: 429 });
    });
  });

  describe("home curation", () => {
    const sermon = { id: "s-1", title: "Hope", slug: "hope", durationSeconds: 1800, thumbnailUrl: null, speaker: { id: "p-1", name: "Ada Preacher" }, publishedAt: null };
    const empty = { leadSermon: { mode: "newest", sermonId: null, showUntil: null, sermon: null }, listeningPicks: [], verses: [] };
    const verse = { date: "2026-12-12", reference: "Isaiah 40:31", translation: "KJV", text: "But they that wait upon the LORD shall renew their strength" };
    const apiState = {
      draft: {
        leadSermon: { mode: "pick_one", sermonId: "s-1", showUntil: "2026-12-31", sermon },
        listeningPicks: [{ sermonId: "s-1", position: 1, sermon }, { sermonId: "s-gone", position: 2, sermon: null }],
        verses: [verse],
      },
      published: empty,
      hasUnpublishedChanges: true,
      publishedAt: "2026-12-10T09:00:00Z",
      publishedById: "a-1",
      lockVersion: 4,
    };
    const draft = {
      lead: { mode: "pick" as const, sermonId: "s-1", until: "2026-12-31" },
      picks: ["s-1", "s-gone"],
      verses: [verse],
    };

    it("reads the draft and what's published, with the sermons they name", async () => {
      vi.stubGlobal("fetch", serve({ "GET /admin/home-curation": () => json(200, { success: true, data: apiState }) }));
      const state = await newStore().dispatch(adminApi.endpoints.getCuration.initiate()).unwrap();
      expect(state).toEqual({
        draft,
        published: { lead: { mode: "newest", sermonId: null, until: null }, picks: [], verses: [] },
        hasUnpublishedChanges: true,
        publishedAt: "2026-12-10T09:00:00Z",
        lockVersion: 4,
        sermons: { "s-1": { id: "s-1", title: "Hope", speakerName: "Ada Preacher", durationSeconds: 1800, thumbnailUrl: null } },
      });
    });

    it("saves a draft as the API takes it, with the version it was made from", async () => {
      const bodies: unknown[] = [];
      vi.stubGlobal(
        "fetch",
        serve({
          "PUT /admin/home-curation/draft": async (request) => {
            bodies.push(await request.json());
            return json(200, { success: true, data: { hasUnpublishedChanges: true, lockVersion: 5 } });
          },
        })
      );
      await newStore().dispatch(adminApi.endpoints.saveCurationDraft.initiate({ draft, lockVersion: 4 })).unwrap();
      expect(bodies).toEqual([
        {
          config: {
            lead_sermon: { mode: "pick_one", sermon_id: "s-1", show_until: "2026-12-31" },
            listening_picks: [{ sermon_id: "s-1" }, { sermon_id: "s-gone" }],
            verses: [verse],
          },
          lock_version: 4,
        },
      ]);
    });

    it("publishes: saves the edits first, then publishes with the version the save gave back", async () => {
      const asked: string[] = [];
      vi.stubGlobal(
        "fetch",
        serve({
          "PUT /admin/home-curation/draft": () => {
            asked.push("draft");
            return json(200, { success: true, data: { hasUnpublishedChanges: true, lockVersion: 5 } });
          },
          "POST /admin/home-curation/publish": async (request) => {
            asked.push(`publish ${JSON.stringify(await request.json())}`);
            return json(200, { success: true, data: { lockVersion: 6, hasUnpublishedChanges: false } });
          },
        })
      );
      const store = newStore();
      await store.dispatch(adminApi.endpoints.publishCuration.initiate({ draft, lockVersion: 4 })).unwrap();
      // Nothing edited since the draft was saved: straight to publish.
      await store.dispatch(adminApi.endpoints.publishCuration.initiate({ draft: null, lockVersion: 6 })).unwrap();
      expect(asked).toEqual(["draft", 'publish {"lock_version":5}', 'publish {"lock_version":6}']);
    });

    it("doesn't publish when the save is refused, and doesn't reload the settings over the edits", async () => {
      let reads = 0;
      const routes = serve({
        "GET /admin/home-curation": () => {
          reads += 1;
          return json(200, { success: true, data: apiState });
        },
        "PUT /admin/home-curation/draft": () =>
          json(409, { success: false, error: { code: "home_curation_conflict", message: "The configuration changed since it was loaded.", details: { fields: { lockVersion: ["is stale"] } } } }),
      });
      vi.stubGlobal("fetch", routes);
      const store = newStore();
      await store.dispatch(adminApi.endpoints.getCuration.initiate());
      await expect(store.dispatch(adminApi.endpoints.publishCuration.initiate({ draft, lockVersion: 4 })).unwrap()).rejects.toMatchObject({ status: 409 });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(reads).toBe(1);
      expect(routes.mock.calls.some(([input]) => String(input instanceof Request ? input.url : input).includes("/publish"))).toBe(false);
    });

    it("discards the draft and reads the settings again", async () => {
      let reads = 0;
      vi.stubGlobal(
        "fetch",
        serve({
          "GET /admin/home-curation": () => {
            reads += 1;
            return json(200, { success: true, data: apiState });
          },
          "POST /admin/home-curation/discard": () => json(200, { success: true, data: { hasUnpublishedChanges: false, lockVersion: 5 } }),
        })
      );
      const store = newStore();
      await store.dispatch(adminApi.endpoints.getCuration.initiate());
      await store.dispatch(adminApi.endpoints.discardCurationDraft.initiate({ lockVersion: 4 })).unwrap();
      await vi.waitFor(() => expect(reads).toBe(2));
    });
  });
});
