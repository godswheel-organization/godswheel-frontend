import { describe, expect, it } from "vitest";
import { readReportDescription, reportDescription, REPORT_REASONS } from "./reasons";

describe("report descriptions", () => {
  it("leads with the reason, then the details", () => {
    expect(reportDescription("wrong_information", "  The date is wrong. ")).toBe("Wrong information: The date is wrong.");
    expect(reportDescription("rights_concern", "")).toBe("Rights or copyright concern");
  });

  it("is always long enough for the API (at least 5 characters)", () => {
    for (const { value } of REPORT_REASONS) expect(reportDescription(value, "").length).toBeGreaterThanOrEqual(5);
  });

  it("reads the reason back for the admin", () => {
    expect(readReportDescription("Wrong information: The date is wrong.")).toEqual({ reason: "wrong_information", details: "The date is wrong." });
    expect(readReportDescription("Inappropriate content")).toEqual({ reason: "inappropriate_content", details: "" });
    expect(readReportDescription("Other: Keeps buffering:\nevery minute")).toEqual({ reason: "other", details: "Keeps buffering:\nevery minute" });
  });

  it("keeps a description that doesn't lead with a reason as it is", () => {
    expect(readReportDescription("Otherwise great, but the audio is quiet.")).toEqual({ reason: null, details: "Otherwise great, but the audio is quiet." });
  });
});
