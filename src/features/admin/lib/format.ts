import type { AdminScripture } from "../types";

// "25 min", "1 h 5 min"; "—" when unknown.
export function formatMinutes(seconds: number | null | undefined): string {
  if (!seconds) return "—";
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
}

// "25:09", "1:02:09".
export function formatClock(seconds: number | null | undefined): string {
  if (!seconds) return "--:--";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

// "23 Nov 2026".
export const formatDate = (iso: string | null | undefined) => (iso ? dateFormat.format(new Date(iso)) : "—");
// "1 Dec 2026, 07:00".
export const formatDateTime = (iso: string | null | undefined) => (iso ? dateTimeFormat.format(new Date(iso)) : "—");

// "Today", "Yesterday", "3 days ago", then the date.
export function formatDay(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return "—";
  const date = new Date(iso);
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(now) - startOf(date)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return formatDate(iso);
}

// "3 hours ago", "2 days ago", "just now".
export function formatAgo(iso: string | null | undefined, now = new Date()): string {
  if (!iso) return "—";
  const minutes = Math.round((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return days === 1 ? "Yesterday" : `${days} days ago`;
  return formatDate(iso);
}

// "Matthew 3:13–17", "Psalms 23".
export function scriptureLabel({ book, chapter, startVerse, endVerse }: AdminScripture): string {
  if (!startVerse) return `${book} ${chapter}`;
  return `${book} ${chapter}:${startVerse}${endVerse && endVerse !== startVerse ? `–${endVerse}` : ""}`;
}

// "AB" for "Dr Allan Brown": the first letters of the last two words, titles skipped.
export function initials(name: string): string {
  const words = name.replace(/\b(dr|rev|pastor|prophet|mr|mrs|ms)\.?\s+/gi, "").split(/[\s.]+/).filter(Boolean);
  return words.map((word) => word[0]).slice(0, 1).concat(words.length > 1 ? [words.at(-1)![0]] : []).join("").toUpperCase();
}

// YYYY-MM-DD in local time.
export function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

// Folds case and accents, so "beni" finds "Béni".
export const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
