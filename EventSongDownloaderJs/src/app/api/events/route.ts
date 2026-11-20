import type { CtEvent } from '@/lib/types';
import { withChurchTools } from '@/lib/server/auth';
import { fetchAllEvents } from '@/lib/server/churchtools';
import { HttpError, json } from '@/lib/server/http';
import { toCtEvent } from '@/lib/server/mappers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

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

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const from = params.get('from');
  const to = params.get('to');

  return withChurchTools(async ({ client }) => {
    const fromTime = parseDay(from, 'from');
    const toTime = parseDay(to, 'to');
    if (fromTime > toTime) throw new HttpError(400, '"from" must not be after "to"');
    if ((toTime - fromTime) / DAY_MS > MAX_RANGE_DAYS) throw new HttpError(400, `The range must not exceed ${MAX_RANGE_DAYS} days`);

    const events = await fetchAllEvents(client, from as string, to as string);
    return json<CtEvent[]>(events.map(toCtEvent));
  });
}
