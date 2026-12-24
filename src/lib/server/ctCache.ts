import { getStatus } from './churchtools';

/**
 * Small in-memory cache for what the app reads from ChurchTools, so a whole band opening the same event causes one
 * request instead of one per device. This file only knows keys and ages; who may read which key is decided in
 * serviceData.ts.
 *
 * - An entry is refreshed at most every REFRESH_MS, by the first request that needs it afterwards. Requests that
 *   arrive meanwhile wait for that one.
 * - If ChurchTools cannot answer (429, 5xx, timeout), the last known state is used, for at most MAX_STALE_MS.
 */

export const REFRESH_MS = 15_000;
/**
 * The last known state is not used any more after this time. Entries nobody read for so long are dropped, except files.
 */
const MAX_STALE_MS = 60 * 60_000;
/** After a 429, what is already known is not refreshed for this long. */
const RATE_LIMIT_PAUSE_MS = 30_000;
/** Limit for the file contents; the ones not used for the longest time are dropped first. */
const MAX_FILE_BYTES = 64 * 1024 * 1024;

/** ChurchTools answered 403 or 404. Shaped like its client's errors, without the request (it contains cookies). */
interface Refusal {
  status: number;
  response: { status: number; data: { message?: unknown; translatedMessage?: unknown } };
}

interface Result {
  value?: unknown;
  refusal?: Refusal;
  /** When ChurchTools gave this answer. */
  at: number;
}

interface Entry {
  result: Result | null;
  /** When ChurchTools was last asked (also without success); 0 = the entry is known to be outdated. */
  checkedAt: number;
  usedAt: number;
  bytes: number;
  loading: Promise<Result> | null;
  /** User id -> when the user last read the entry. */
  readers: Map<number, number>;
}

interface State {
  entries: Map<string, Entry>;
  pausedUntil: number;
}

const STATE_KEY = Symbol.for('event-song-downloader.ctCache');

function state(): State {
  const g = globalThis as unknown as Record<symbol, State | undefined>;
  return (g[STATE_KEY] ??= { entries: new Map(), pausedUntil: 0 });
}

/** ChurchTools answered 429: leave it alone for a while. */
export function noteRateLimit(): void {
  state().pausedUntil = Date.now() + RATE_LIMIT_PAUSE_MS;
}

export const isRateLimited = (): boolean => state().pausedUntil > Date.now();

function toRefusal(err: unknown, status: number): Refusal {
  const data = (err as { response?: { data?: Refusal['response']['data'] } }).response?.data;
  return { status, response: { status, data: { message: data?.message, translatedMessage: data?.translatedMessage } } };
}

/** Asks ChurchTools. Throws only if there is no answer to fall back on, or if the user's login has expired. */
async function load(entry: Entry, fetchValue: () => Promise<unknown>): Promise<Result> {
  try {
    return { value: await fetchValue(), at: Date.now() };
  } catch (err) {
    const status = getStatus(err);
    if (status === 403 || status === 404) return { refusal: toRefusal(err, status), at: Date.now() };
    if (status === 429) noteRateLimit();
    const unavailable = status === undefined || status === 429 || status >= 500;
    if (unavailable && entry.result && Date.now() - entry.result.at < MAX_STALE_MS) return entry.result;
    throw err;
  }
}

function prune(): void {
  const { entries } = state();
  const now = Date.now();
  let bytes = 0;
  for (const [key, entry] of entries) {
    if (!entry.loading && entry.bytes === 0 && now - entry.usedAt > MAX_STALE_MS) entries.delete(key);
    else bytes += entry.bytes;
  }
  if (bytes <= MAX_FILE_BYTES) return;
  const files = [...entries].filter(([, e]) => e.bytes > 0).sort(([, a], [, b]) => a.usedAt - b.usedAt);
  for (const [key, entry] of files) {
    if (bytes <= MAX_FILE_BYTES) break;
    entries.delete(key);
    bytes -= entry.bytes;
  }
}

export interface CacheOptions {
  /** Remembered as a reader of the entry (see `readBy`). */
  userId?: number;
  /** How long the value needs no refresh (default REFRESH_MS). */
  refreshMs?: number;
}

export interface Cached<T> {
  value: T;
  /** When ChurchTools gave this answer. */
  at: number;
}

/**
 * The value of `key`, from the cache or with `fetchValue`. A 403 / 404 of ChurchTools is kept like a value and thrown
 * for every reader. The value is shared between requests: never modify it.
 */
export async function cached<T>(
  key: string,
  fetchValue: () => Promise<T>,
  { userId, refreshMs = REFRESH_MS }: CacheOptions = {},
): Promise<Cached<T>> {
  const { entries } = state();
  for (;;) {
    let entry = entries.get(key);
    if (!entry)
      entries.set(
        key,
        (entry = { result: null, checkedAt: 0, usedAt: 0, bytes: 0, loading: null, readers: new Map() }),
      );
    const now = Date.now();
    entry.usedAt = now;

    let result = entry.result;
    const usable =
      result !== null &&
      entry.checkedAt > 0 &&
      (now - entry.checkedAt < refreshMs || (isRateLimited() && now - result.at < MAX_STALE_MS));
    if (!usable) {
      if (entry.loading) {
        try {
          result = await entry.loading;
        } catch (err) {
          if (getStatus(err) === 401) continue; // the login of the user who asked first has expired, not this one's
          throw err;
        }
      } else {
        const current = entry;
        const loading = load(current, fetchValue);
        current.loading = loading;
        try {
          result = await loading;
          current.result = result;
          current.checkedAt = Date.now();
          current.bytes = result.value instanceof Uint8Array ? result.value.byteLength : 0;
        } finally {
          current.loading = null;
        }
        prune();
      }
    }

    const { value, refusal, at } = result as Result;
    if (refusal) throw refusal;
    if (userId !== undefined) entry.readers.set(userId, Date.now());
    return { value: value as T, at };
  }
}

/** The entries whose key starts with `prefix` have changed in ChurchTools: the next request reads them again. */
export function markChanged(prefix: string): void {
  const { entries } = state();
  for (const [key, entry] of entries) {
    // a new object: an answer that is still on its way is from before the change and must not end up in it
    if (key.startsWith(prefix)) entries.set(key, { ...entry, checkedAt: 0, loading: null });
  }
}

/** Values under `prefix` that were checked within `maxAgeMs`. */
export function peek<T>(prefix: string, maxAgeMs: number): T[] {
  const now = Date.now();
  return [...state().entries]
    .filter(([key, e]) => key.startsWith(prefix) && e.result && !e.result.refusal && now - e.checkedAt < maxAgeMs)
    .map(([, e]) => e.result?.value as T);
}

/** Values under `prefix` that the user has read within `maxAgeMs`. */
export function readBy<T>(prefix: string, userId: number, maxAgeMs: number): T[] {
  const now = Date.now();
  return [...state().entries]
    .filter(
      ([key, e]) =>
        key.startsWith(prefix) && e.result && !e.result.refusal && now - (e.readers.get(userId) ?? 0) < maxAgeMs,
    )
    .map(([, e]) => e.result?.value as T);
}
