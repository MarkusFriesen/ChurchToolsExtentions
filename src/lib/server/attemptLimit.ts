import { HttpError } from './http';

/**
 * Limits failed logins, so passwords and two-factor codes cannot be guessed by trying (next to the limit of the
 * reverse proxy, which not every installation has). Kept in this process's memory, like the live sync rooms.
 */

const WINDOW_MS = 10 * 60_000;
/** Safety limit for the memory used; the oldest entries are dropped first. */
const MAX_KEYS = 10_000;

interface Attempts {
  count: number;
  until: number;
}

// kept on globalThis so the counts survive module reloads in development
const store = globalThis as typeof globalThis & { __loginAttempts?: Map<string, Attempts> };
const attempts: Map<string, Attempts> = (store.__loginAttempts ??= new Map());

function current(key: string): Attempts {
  const known = attempts.get(key);
  if (known && known.until > Date.now()) return known;
  attempts.delete(key); // so the new entry goes to the end of the map
  const fresh = { count: 0, until: Date.now() + WINDOW_MS };
  attempts.set(key, fresh);
  if (attempts.size > MAX_KEYS) attempts.delete(attempts.keys().next().value as string);
  return fresh;
}

/**
 * Counts an attempt under `key`; 429 if there were `max` failed ones within ten minutes. It counts as failed until the
 * returned function is called, so attempts sent at the same time cannot get past the limit.
 */
export function beginAttempt(key: string, max: number): () => void {
  const entry = current(key);
  if (entry.count >= max) throw new HttpError(429, (m) => m.tooManyAttempts);
  entry.count++;
  return () => {
    entry.count--;
  };
}

/**
 * The address the request came from: the last one in `X-Forwarded-For`, which the reverse proxy in front of the app
 * has added itself. The ones before it are sent by the client and can be made up.
 */
export function clientAddress(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',').pop()?.trim() || 'unknown';
}
