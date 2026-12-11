import { describe, expect, it } from "vitest";
import { editedLabel } from "./editedLabel";

const NOW = Date.parse("2026-12-11T20:00:00Z");
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe("editedLabel", () => {
  it("says how long ago, then the date", () => {
    expect(editedLabel(ago(20 * 1000), NOW)).toBe("Edited just now");
    expect(editedLabel(ago(5 * 60 * 1000), NOW)).toBe("Edited 5 minutes ago");
    expect(editedLabel(ago(3 * 60 * 60 * 1000), NOW)).toBe("Edited 3 hours ago");
    expect(editedLabel(ago(26 * 60 * 60 * 1000), NOW)).toBe("Edited yesterday");
    expect(editedLabel(ago(3 * 24 * 60 * 60 * 1000), NOW)).toBe("Edited 3 days ago");
    expect(editedLabel("2026-11-02T10:00:00Z", NOW)).toBe("Edited 2 Nov");
    expect(editedLabel("2025-11-02T10:00:00Z", NOW)).toBe("Edited 2 Nov 2025");
  });

  it("leaves it out when the time isn't known", () => {
    expect(editedLabel(undefined, NOW)).toBeNull();
    expect(editedLabel("not a date", NOW)).toBeNull();
  });
});
