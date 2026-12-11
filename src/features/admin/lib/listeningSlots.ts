import type { ListeningDay } from "../types";

const DAY_MS = 86_400_000;
const utcDate = (time: number) => new Date(time).toISOString().slice(0, 10);

// Every day of the period, the way the API counts it: its days are UTC dates, "this week" runs Monday to Sunday,
// and "last 30 days" goes back 30 days from now (31 dates, today included). The API leaves out days with no
// listening, so those come back as zeros; days still to come this week have no day at all (they show empty).
export function listeningSlots(days: ListeningDay[], weekly: boolean, now = new Date()): { date: string; day: ListeningDay | null }[] {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = weekly ? today - ((new Date(today).getUTCDay() + 6) % 7) * DAY_MS : today - 30 * DAY_MS;
  const byDate = new Map(days.map((day) => [day.date, day]));
  return Array.from({ length: weekly ? 7 : 31 }, (_, index) => {
    const time = start + index * DAY_MS;
    const date = utcDate(time);
    const day = byDate.get(date) ?? (time <= today ? { date, plays: 0, minutesListened: 0, completionRate: 0 } : null);
    return { date, day };
  });
}
