// The admin's session on this device, kept apart from the listener app's (lib/api/auth/accessToken.ts): signing in
// to the admin side doesn't sign you in as a listener, and signing out of one leaves the other alone.

import type { AdminUser } from "../types";

interface StoredAdminSession {
  accessToken: string;
  admin: AdminUser;
}

export const ADMIN_SESSION_STORAGE_KEY = "godswheel_admin_session";
// Says only "an admin is signed in on this browser" (no token), so src/proxy.ts can send everyone else to the admin
// sign-in page before any admin page renders. It decides nothing: every admin call is checked by the API itself.
export const ADMIN_HINT_COOKIE = "godswheel_admin";

let fallback: StoredAdminSession | null = null;

function isStoredAdminSession(value: unknown): value is StoredAdminSession {
  const session = value as StoredAdminSession | null;
  return (
    typeof session?.accessToken === "string" &&
    session.accessToken.length > 0 &&
    typeof session.admin?.id === "string" &&
    typeof session.admin.fullName === "string" &&
    typeof session.admin.email === "string"
  );
}

function read(): StoredAdminSession | null {
  if (typeof window === "undefined") return null;
  let raw: string | null;
  try {
    raw = localStorage.getItem(ADMIN_SESSION_STORAGE_KEY);
  } catch {
    return fallback;
  }
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isStoredAdminSession(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeHint(signedIn: boolean) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  // Scoped to /admin, so the listener app never sees it. It lasts as long as browsers allow (about 400 days), like
  // the token it stands for, and is renewed on every visit (syncAdminHint).
  document.cookie = signedIn
    ? `${ADMIN_HINT_COOKIE}=1; Path=/admin; Max-Age=${400 * 24 * 60 * 60}; SameSite=Strict${secure}`
    : `${ADMIN_HINT_COOKIE}=; Path=/admin; Max-Age=0; SameSite=Strict${secure}`;
}

function write(session: StoredAdminSession | null) {
  fallback = session;
  writeHint(session !== null);
  try {
    if (session) localStorage.setItem(ADMIN_SESSION_STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(ADMIN_SESSION_STORAGE_KEY);
  } catch {
    // Storage blocked: the in-memory fallback holds it for this tab.
  }
}

export function saveAdminSession(accessToken: string, admin: AdminUser) {
  write({ accessToken, admin: { id: admin.id, fullName: admin.fullName, email: admin.email, role: admin.role } });
}

export const getAdminAccessToken = (): string | null => read()?.accessToken ?? null;

export const getSavedAdmin = (): AdminUser | null => read()?.admin ?? null;

export function clearAdminSession() {
  write(null);
}

// Brings the hint cookie in line with the saved session (renews it, or clears one left without a session).
export function syncAdminHint() {
  if (typeof window !== "undefined") writeHint(read() !== null);
}
