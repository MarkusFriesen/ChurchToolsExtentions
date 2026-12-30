import type { LiveEvent } from '@/lib/liveTypes';
import { HttpError, json } from '@/lib/server/http';
import { preloadSetlists, withSongs } from '@/lib/server/live';
import { withSource } from '@/lib/server/source';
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

/** Events in the range on the given weekdays that have at least one song in their agenda. */
export async function GET(request: Request): Promise<Response> {
  return withSource(async (source) => {
    const params = new URL(request.url).searchParams;
    const { from, to } = parseDateRange(params);
    const days = parseDays(params.get('days'));
    const weekdayOf = weekdayIn(params.get('tz') || 'UTC');

    const services = await source.listServices(from, to);
    // filter by weekday before reading the agendas
    const onDays = services.filter((s) => days.has(weekdayOf(s.startDate)));
    const list = await withSongs(source, onDays);
    const withSongsIds = new Set(list.map((e) => e.id));
    // goes on in the background after the response
    void preloadSetlists(source, onDays.filter((s) => withSongsIds.has(s.id)));
    return json<LiveEvent[]>(list);
  });
}
