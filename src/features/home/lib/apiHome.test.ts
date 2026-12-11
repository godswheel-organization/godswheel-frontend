import { describe, expect, it } from "vitest";
import { toHomeContent, toHomeVerse } from "./apiHome";

const brief = (id: string) => ({ id, title: `Sermon ${id}`, slug: id, durationSeconds: 600, thumbnailUrl: null, speaker: { id: "p-1", name: "Ada Preacher" }, publishedAt: "2026-12-01T09:00:00Z" });

describe("GET /home", () => {
  it("reads the lead sermon and the picks, in order", () => {
    const home = toHomeContent({ leadSermon: brief("s-1"), listeningPicks: [brief("s-3"), brief("s-2")], verseOfDay: null });
    expect(home.lead).toMatchObject({ id: "s-1", title: "Sermon s-1", preacher: "Ada Preacher", durationSeconds: 600 });
    expect(home.picks.map((sermon) => sermon.id)).toEqual(["s-3", "s-2"]);
    expect(toHomeContent({ leadSermon: null, listeningPicks: [] })).toEqual({ lead: null, picks: [] });
  });

  it("reads the day's verse, when there's one to show", () => {
    expect(toHomeVerse({ verseOfDay: { date: "2026-12-11", reference: "Isaiah 40:31", translation: "KJV", text: " They shall mount up. " } })).toEqual({
      reference: "Isaiah 40:31",
      translation: "KJV",
      text: "They shall mount up.",
    });
    expect(toHomeVerse({ verseOfDay: null })).toBeNull();
    expect(toHomeVerse({ verseOfDay: { date: "2026-12-11", reference: "Isaiah 40:31", text: "" } })).toBeNull();
  });
});
