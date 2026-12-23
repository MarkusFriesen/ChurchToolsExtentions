import type { LiveEvent } from '@/lib/liveTypes';
import { withChurchTools } from '@/lib/server/auth';
import { HttpError, json } from '@/lib/server/http';
import { preloadSetlists, toLiveEvent, withSongs } from '@/lib/server/live';
import { readEvents } from '@/lib/server/serviceData';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Must cover the largest weeks choice of the filter (8 weeks) plus the day before today. */
const MAX_RANGE_DAYS = 62;
const DAY_MS = 24 * 3600 * 1000;

function parseDay(value: string | null, name: string): number {
  const match = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!match) throw new HttpError(400, `Query parameter "${name}" must be a date in the form YYYY-MM-DD`);
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new HttpError(400, `Query parameter "${name}" is not a valid date`);
  }
  return time;
}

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
  const params = new URL(request.url).searchParams;
  const from = params.get('from');
  const to = params.get('to');

  return withChurchTools(async (churchTools) => {
    const fromTime = parseDay(from, 'from');
    const toTime = parseDay(to, 'to');
    const days = parseDays(params.get('days'));
    const weekdayOf = weekdayIn(params.get('tz') || 'UTC');
    if (fromTime > toTime) throw new HttpError(400, '"from" must not be after "to"');
    if ((toTime - fromTime) / DAY_MS > MAX_RANGE_DAYS) throw new HttpError(400, `The range must not exceed ${MAX_RANGE_DAYS} days`);

    const events = await readEvents(churchTools, from as string, to as string);
    // filter by weekday before reading the agendas
    const onDays = events.filter((e) => days.has(weekdayOf(toLiveEvent(e).startDate)));
    const list = await withSongs(churchTools, onDays);
    const withSongsIds = new Set(list.map((e) => e.id));
    // goes on in the background after the response
    void preloadSetlists(churchTools, onDays.filter((e) => withSongsIds.has(toLiveEvent(e).id)));
    return json<LiveEvent[]>(list);
  });
}
