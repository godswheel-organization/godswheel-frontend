import { toSermon, type ApiSermonSummary } from "@/features/sermons/lib/apiSermon";
import type { Sermon } from "@/features/sermons/types";

// GET /home: what the admins chose for Home (see the admin's Home & Curation). The lead is always there while any
// sermon is published: the API falls back to the newest one itself.

interface ApiVerse {
  date?: string;
  reference?: string | null;
  translation?: string | null;
  text?: string | null;
}

export interface ApiHome {
  leadSermon?: ApiSermonSummary | null;
  listeningPicks?: ApiSermonSummary[] | null;
  verseOfDay?: ApiVerse | null;
}

export interface HomeVerse {
  reference: string;
  // e.g. "KJV".
  translation: string;
  text: string;
}

export interface HomeContent {
  lead: Sermon | null;
  // "For your listening", in the admins' order. Empty: they chose none.
  picks: Sermon[];
}

export function toHomeContent(api: ApiHome): HomeContent {
  return {
    lead: api.leadSermon ? toSermon(api.leadSermon) : null,
    picks: (api.listeningPicks ?? []).map(toSermon),
  };
}

// The day's verse, when the admins planned one (null: the app's own rotation picks it).
export function toHomeVerse(api: ApiHome): HomeVerse | null {
  const verse = api.verseOfDay;
  const reference = verse?.reference?.trim();
  const text = verse?.text?.trim();
  return reference && text ? { reference, text, translation: verse?.translation?.trim() || "KJV" } : null;
}
