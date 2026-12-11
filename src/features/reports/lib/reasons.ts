import type { ReportReason } from "../types";

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: "wrong_information", label: "Wrong information" },
  { value: "rights_concern", label: "Rights or copyright concern" },
  { value: "inappropriate_content", label: "Inappropriate content" },
  { value: "other", label: "Other" },
];

export const REPORT_DETAILS_MAX = 2000;

// The API keeps one free-text description per report (5 to 5,000 characters), with no reason field, so the reason
// leads it: "Wrong information: The date is wrong." Every label is at least 5 characters, so a reason alone is valid.
export function reportDescription(reason: ReportReason, details: string): string {
  const label = REPORT_REASONS.find((option) => option.value === reason)?.label ?? "Other";
  const text = details.trim();
  return text ? `${label}: ${text}` : label;
}

// The other way, for the admin: the reason a description starts with (null if none) and what follows it.
export function readReportDescription(description: string): { reason: ReportReason | null; details: string } {
  const text = description.trim();
  for (const { value, label } of REPORT_REASONS) {
    if (text === label) return { reason: value, details: "" };
    if (text.startsWith(`${label}:`)) return { reason: value, details: text.slice(label.length + 1).trim() };
  }
  return { reason: null, details: text };
}
