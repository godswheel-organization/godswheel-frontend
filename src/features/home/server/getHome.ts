import { toSermon, type ApiSermon } from "@/features/sermons/lib/apiSermon";
import { apiGet, remembered } from "@/features/sermons/server/apiFetch";
import type { Sermon } from "@/features/sermons/types";
import { toHomeContent, type ApiHome, type HomeContent } from "../lib/apiHome";

// GET /home is slow (often 2.5 to 3 seconds). Waiting only the usual 2.5 seconds, most reads gave up and the last
// copy stayed on Home, so what admins published could take many minutes to show.
const HOME_TIMEOUT_MS = 8000;
// Short, so what admins publish shows within seconds.
const HOME_TTL_MS = 15 * 1000;
// Sermons themselves rarely change.
const SERMON_TTL_MS = 10 * 60 * 1000;

// GET /home describes each sermon briefly (no categories or passages), so each is read in full too: the cards draw
// their artwork from the category and the landing page's player shows the passage. Kept here by id, so a fresh
// Home only waits on GET /home. One that can't be read keeps the brief description (and is tried again next time).
const fullSermons = new Map<string, { sermon: Sermon; at: number }>();

async function full(sermon: Sermon): Promise<Sermon> {
  const kept = fullSermons.get(sermon.id);
  if (kept && Date.now() - kept.at < SERMON_TTL_MS) return kept.sermon;
  try {
    const { data } = await apiGet<{ data: ApiSermon }>(`/sermons/${encodeURIComponent(sermon.id)}`);
    const record = toSermon(data);
    fullSermons.set(sermon.id, { sermon: record, at: Date.now() });
    return record;
  } catch {
    return kept?.sermon ?? sermon;
  }
}

// Home's lead sermon and picks, for Home and the landing page.
export const getHome = remembered(
  async (): Promise<HomeContent> => {
    const { data } = await apiGet<{ data: ApiHome }>("/home", { timeoutMs: HOME_TIMEOUT_MS });
    const { lead, picks } = toHomeContent(data);
    const [fullLead, ...fullPicks] = await Promise.all([lead && full(lead), ...picks.map(full)]);
    return { lead: fullLead, picks: fullPicks.filter((sermon): sermon is Sermon => sermon !== null) };
  },
  { ttlMs: HOME_TTL_MS, fallback: { lead: null, picks: [] } }
);
