import { describe, expect, it } from "vitest";
import { listeningSlots } from "./listeningSlots";

const day = (date: string, plays: number) => ({ date, plays, minutesListened: plays * 10, completionRate: 50 });

describe("listeningSlots", () => {
  // Friday 11 December 2026, late evening in UTC.
  const now = new Date("2026-12-11T22:30:00Z");

  it("runs this week from Monday, with zeros for quiet days and nothing for days to come", () => {
    const slots = listeningSlots([day("2026-12-11", 1)], true, now);
    expect(slots.map((slot) => slot.date)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
    expect(slots[0].day).toEqual({ date: "2026-12-07", plays: 0, minutesListened: 0, completionRate: 0 });
    expect(slots[4].day?.plays).toBe(1);
    expect(slots[5].day).toBeNull();
  });

  it("goes back 30 days for the last 30 days, today included", () => {
    const slots = listeningSlots([day("2026-11-11", 2)], false, now);
    expect(slots).toHaveLength(31);
    expect(slots[0]).toMatchObject({ date: "2026-11-11", day: { plays: 2 } });
    expect(slots[30].date).toBe("2026-12-11");
    expect(slots.every((slot) => slot.day !== null)).toBe(true);
  });

  it("starts a Sunday's week on the Monday before", () => {
    const slots = listeningSlots([], true, new Date("2026-12-13T09:00:00Z"));
    expect(slots[0].date).toBe("2026-12-07");
    expect(slots[6]).toMatchObject({ date: "2026-12-13", day: { plays: 0 } });
  });
});
