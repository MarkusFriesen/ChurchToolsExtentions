import { HttpError } from './http';

/** Event ids must be positive integers (they are interpolated into a ChurchTools URL). */
export function parseEventId(raw: string): number {
  if (!/^\d{1,9}$/.test(raw) || Number(raw) <= 0) throw new HttpError(400, 'Invalid event id');
  return Number(raw);
}

/** Must cover the largest weeks choice of the Live filter (8 weeks) plus the day before today. */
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

/** The query parameters `from` and `to` (`YYYY-MM-DD`), checked: valid days, in order and not too far apart. */
export function parseDateRange(params: URLSearchParams): { from: string; to: string } {
  const from = params.get('from');
  const to = params.get('to');
  const fromTime = parseDay(from, 'from');
  const toTime = parseDay(to, 'to');
  if (fromTime > toTime) throw new HttpError(400, '"from" must not be after "to"');
  if ((toTime - fromTime) / DAY_MS > MAX_RANGE_DAYS) throw new HttpError(400, `The range must not exceed ${MAX_RANGE_DAYS} days`);
  return { from: from as string, to: to as string };
}
