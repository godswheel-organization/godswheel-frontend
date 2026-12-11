import { describe, expect, it } from "vitest";
import { reportSchema } from "./report.schema";

const errorsOf = (values: unknown) => {
  const result = reportSchema.safeParse(values);
  return result.success ? {} : Object.fromEntries(result.error.issues.map((issue) => [issue.path.join("."), issue.message]));
};

describe("reportSchema", () => {
  it("needs a reason", () => {
    expect(errorsOf({ details: "" })).toEqual({ reason: "Choose what the issue is" });
  });

  it("lets a named reason go without details", () => {
    expect(errorsOf({ reason: "wrong_information", details: "   " })).toEqual({});
  });

  it("asks for details when the reason is Other", () => {
    expect(errorsOf({ reason: "other", details: "  " })).toEqual({ details: "Tell us what's wrong" });
    expect(errorsOf({ reason: "other", details: "Audio cuts out at 12:00" })).toEqual({});
  });
});
