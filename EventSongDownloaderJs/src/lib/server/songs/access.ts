import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import type { SessionUser } from '@/lib/types';
import { getStatus } from '../churchtools';
import { HttpError } from '../http';

/**
 * Access checks for the song store. The store is shared by all users of the app, so every
 * route checks that the current user may read songs in ChurchTools (cached per user for a few
 * minutes) - otherwise a user without song permissions could read the synchronized files.
 */

const ACCESS_TTL_MS = 5 * 60_000;
const CACHE_KEY = Symbol.for('event-song-downloader.songAccess');

function cache(): Map<number, number> {
  const g = globalThis as unknown as Record<symbol, Map<number, number> | undefined>;
  return (g[CACHE_KEY] ??= new Map());
}

/** `fresh`: skip the cache, i.e. also verify that the ChurchTools session is still valid. */
export async function requireSongAccess(client: ChurchToolsClient, user: SessionUser, { fresh = false } = {}): Promise<void> {
  const until = cache().get(user.id);
  if (!fresh && until && until > Date.now()) return;
  try {
    await client.get('/songs', { page: 1, limit: 1 });
  } catch (err) {
    const status = getStatus(err);
    if (status === 403) throw new HttpError(403, 'Du hast in ChurchTools keine Berechtigung, Lieder zu sehen.');
    throw err; // 401 is handled by withChurchTools
  }
  cache().set(user.id, Date.now() + ACCESS_TTL_MS);
}

/** Forces the next request of the user to check ChurchTools again (e.g. after a 401 in the sync job). */
export function forgetSongAccess(userId: number): void {
  cache().delete(userId);
}

/**
 * CSRF protection for multipart requests (they cannot be limited to `application/json`):
 * the browser's `Origin` must be this app's host, and `Sec-Fetch-Site` (if sent) same-origin.
 */
export function requireSameOrigin(request: Request): void {
  const forbidden = () => new HttpError(403, 'Anfrage von fremder Herkunft abgelehnt');
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') throw forbidden();
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() || request.headers.get('host');
  if (!origin || !host) throw forbidden();
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw forbidden();
  }
  if (originHost.toLowerCase() !== host.toLowerCase()) throw forbidden();
}
