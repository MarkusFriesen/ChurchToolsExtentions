import type { LiveEvent } from '@/lib/liveTypes';
import { withChurchTools } from '@/lib/server/auth';
import { isHubMode } from '@/lib/server/config';
import { HttpError, json } from '@/lib/server/http';
import { withHubUser } from '@/lib/server/hub/access';
import { listSnapshots, toLiveEvent as snapshotEvent } from '@/lib/server/hub/snapshots';
import { preloadSetlists, toLiveEvent, withSongs } from '@/lib/server/live';
import { readEvents } from '@/lib/server/serviceData';
import { parseDateRange } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Weekdays to keep, 0 = Sunday as in Date.getDay, e.g. "0,3". */
function parseDays(value: string | null): Set<number> {
  const days = (value ?? '').split(',').map((d) => d.trim());
  if (!value || days.some((d) => !/^[0-6]$/.test(d))) throw new HttpError(400, 'Query parameter "days" must list weekdays 0-6, separated by commas');
  return new Set(days.map(Number));
}

/** Weekday of the event's start in the device's time zone, so it matches what the filter shows. */
function weekdayIn(timeZone: string): (startDate: string) => number {
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' });
  } catch {
    throw new HttpError(400, 'Query parameter "tz" is not a known time zone');
  }
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return (startDate) => names.indexOf(format.format(new Date(startDate)));
}

/** The events prepared for the offline hub that match the query, which the caller has checked. */
async function preparedEvents(from: string, to: string, tz: string, onDay: (startDate: string) => boolean) {
  const dayOf = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  return (await listSnapshots()).map(snapshotEvent).filter(({ startDate }) => {
    if (Number.isNaN(Date.parse(startDate))) return false;
    const day = dayOf.format(new Date(startDate)); // YYYY-MM-DD
    return day >= from && day <= to && onDay(startDate);
  });
}

/** Events in the range on the given weekdays that have at least one song in their agenda. */
export async function GET(request: Request): Promise<Response> {
  const parse = () => {
    const params = new URL(request.url).searchParams;
    const { from, to } = parseDateRange(params);
    const days = parseDays(params.get('days'));
    const tz = params.get('tz') || 'UTC';
    const weekdayOf = weekdayIn(tz);
    return { from, to, tz, onDay: (startDate: string) => days.has(weekdayOf(startDate)) };
  };
  if (isHubMode()) {
    return withHubUser(async () => {
      const { from, to, tz, onDay } = parse();
      return json<LiveEvent[]>(await preparedEvents(from, to, tz, onDay));
    });
  }
  return withChurchTools(async (churchTools) => {
    const { from, to, onDay } = parse();
    const events = await readEvents(churchTools, from, to);
    // filter by weekday before reading the agendas
    const onDays = events.filter((e) => onDay(toLiveEvent(e).startDate));
    const list = await withSongs(churchTools, onDays);
    const withSongsIds = new Set(list.map((e) => e.id));
    // goes on in the background after the response
    void preloadSetlists(churchTools, onDays.filter((e) => withSongsIds.has(toLiveEvent(e).id)));
    return json<LiveEvent[]>(list);
  });
}
