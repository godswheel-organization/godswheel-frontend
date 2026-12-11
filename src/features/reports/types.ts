export type ReportReason = "wrong_information" | "rights_concern" | "inappropriate_content" | "other";

// POST /sermons/:id/reports: signed in only, one per listener per sermon. (Anything that isn't about a sermon goes
// to the team by email: see lib/contact.ts.)
export interface ReportRequest {
  sermonId: string;
  reason: ReportReason;
  details: string;
}
