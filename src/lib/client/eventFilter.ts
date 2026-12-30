// Which events the event list shows, on the download page and in Live.

import { addDays, format, type Locale as DateFnsLocale } from "date-fns";
import type { Messages } from "@/i18n/messages";

/** Weekdays (0 = Sunday, as Date.getDay) and how many weeks ahead. Saved per device. */
export interface EventFilter { days: number[]; weeks: number }

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const DEFAULT_FILTER: EventFilter = { days: ALL_DAYS, weeks: 4 };
export const WEEK_CHOICES = [1, 2, 3, 4, 6, 8];
/** The offline hub has only the few events prepared for it: all of them are listed. */
export const EVERYTHING: EventFilter = { days: ALL_DAYS, weeks: Math.max(...WEEK_CHOICES) };
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

/** An event leaves the list this long after it ended. */
const HIDE_AFTER_END_HOURS = 6;

export const ymd = (d: Date) => format(d, "yyyy-MM-dd");

/** Name of a weekday: short ("EEEEEE") or in full. */
export const dayName = (day: number, form: "EEEEEE" | "EEEE", locale: DateFnsLocale) =>
  format(new Date(2024, 0, 7 + day), form, { locale }); // 7 Jan 2024 is a Sunday

export function filterSummary(f: EventFilter, t: Messages["events"], locale: DateFnsLocale): string {
  const chosen = WEEKDAY_ORDER.filter((d) => f.days.includes(d)).map((d) => dayName(d, "EEEEEE", locale));
  return `${f.days.length === 7 ? t.allDays : chosen.join(", ")} · ${t.weeks(f.weeks)}`;
}

export const notOver = (e: { startDate: string; endDate: string }) =>
  Date.parse(e.endDate || e.startDate) > Date.now() - HIDE_AFTER_END_HOURS * 3600_000;

export function inFilter(e: { startDate: string }, f: EventFilter): boolean {
  const start = new Date(e.startDate);
  return f.days.includes(start.getDay()) && ymd(start) <= ymd(addDays(new Date(), f.weeks * 7));
}
