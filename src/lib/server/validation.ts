import { HttpError } from './http';

/** Event ids must be positive integers (they are interpolated into a ChurchTools URL). */
export function parseEventId(raw: string): number {
  if (!/^\d{1,9}$/.test(raw) || Number(raw) <= 0) throw new HttpError(400, 'Invalid event id');
  return Number(raw);
}
