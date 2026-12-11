// "Edited just now", "Edited 5 minutes ago", "Edited yesterday", "Edited 3 days ago", then the date ("Edited 2 Nov",
// with the year when it isn't this year). For the note card on a sermon's page.
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const relative = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });
const thisYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const otherYear = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function editedLabel(iso: string | undefined, now: number): string | null {
  const at = iso ? Date.parse(iso) : NaN;
  if (Number.isNaN(at)) return null;
  const ago = Math.max(0, now - at);
  if (ago < MINUTE) return "Edited just now";
  if (ago < HOUR) return `Edited ${relative.format(-Math.floor(ago / MINUTE), "minute")}`;
  if (ago < DAY) return `Edited ${relative.format(-Math.floor(ago / HOUR), "hour")}`;
  if (ago < 7 * DAY) return `Edited ${relative.format(-Math.floor(ago / DAY), "day")}`;
  const date = new Date(at);
  return `Edited ${(date.getFullYear() === new Date(now).getFullYear() ? thisYear : otherYear).format(date)}`;
}
