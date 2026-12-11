import { API_BASE_URL } from "@/lib/api/auth/apiBase";
import { getAccessToken } from "@/lib/api/auth/accessToken";
import type { Segment } from "./listenedSegments";

// Sends what a signed-in listener heard (POST /sermons/:id/playback-sessions). The API buffers it and saves it about
// once a minute; flush saves it at once (on pause, finish, switching sermon, leaving the page). keepalive lets the
// last send finish after the page has gone, so it's plain fetch, not RTK Query (whose request starts a moment later).
// Resolves false when it should be tried again with the next batch (offline, server trouble).
export async function sendListened(sermonId: string, segments: Segment[], flush: boolean): Promise<boolean> {
  const token = getAccessToken();
  if (!token || segments.length === 0) return true;
  try {
    const response = await fetch(`${API_BASE_URL}/sermons/${encodeURIComponent(sermonId)}/playback-sessions`, {
      method: "POST",
      keepalive: true,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ listened_segments: segments, flush }),
    });
    // A refusal (signed out, not published, out of range) won't go better a second time.
    return response.ok || response.status < 500;
  } catch {
    return false;
  }
}
