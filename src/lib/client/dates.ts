import {
  addDays,
  endOfMonth,
  format,
  isValid,
  parse,
  startOfMonth,
  subDays,
} from "date-fns";
import type { CtEvent } from "@/lib/types";

const DAY_FORMAT = "yyyy-MM-dd";
const MONTH_FORMAT = "yyyy-MM";

/** Local calendar day as `YYYY-MM-DD`. */
export function dayKey(date: Date): string {
  return format(date, DAY_FORMAT);
}

/** Local month as `YYYY-MM`. */
export function monthKey(date: Date): string {
  return format(date, MONTH_FORMAT);
}

/** Parses `YYYY-MM-DD` (local time). Returns null when invalid. */
export function parseDayKey(value: string | null | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = parse(value, DAY_FORMAT, new Date());
  return isValid(parsed) ? parsed : null;
}

/** Parses `YYYY-MM` into the first day of that month (local time). */
export function parseMonthKey(value: string): Date {
  return parse(value, MONTH_FORMAT, new Date());
}

/**
 * Query range for a month, padded by one day on each side so that events near
 * the month boundaries are found regardless of the browser/server timezone.
 */
export function paddedMonthRange(month: Date): { from: string; to: string } {
  return {
    from: dayKey(subDays(startOfMonth(month), 1)),
    to: dayKey(addDays(endOfMonth(month), 1)),
  };
}

export function eventStart(event: CtEvent): Date {
  return new Date(event.startDate);
}

/** All local days (`YYYY-MM-DD`) on which at least one event starts. */
export function daysWithEvents(events: CtEvent[]): Set<string> {
  const days = new Set<string>();
  for (const event of events) {
    const start = eventStart(event);
    if (isValid(start)) days.add(dayKey(start));
  }
  return days;
}

/** The first local day (`YYYY-MM-DD`) after the given one on which an event starts. */
export function nextEventDay(events: CtEvent[], day: string): string | null {
  const later = [...daysWithEvents(events)].filter((d) => d > day);
  return later.length ? later.sort()[0] : null;
}

/** Events starting on the given local day, sorted by start time. */
export function eventsOnDay(events: CtEvent[], day: string): CtEvent[] {
  return events
    .filter((event) => {
      const start = eventStart(event);
      return isValid(start) && dayKey(start) === day;
    })
    .sort((a, b) => eventStart(a).getTime() - eventStart(b).getTime());
}
