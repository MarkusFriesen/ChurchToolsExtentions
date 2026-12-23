import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import type { SessionUser } from '@/lib/types';
import { fetchWhoAmI, getStatus } from '../churchtools';
import { HttpError } from '../http';

/**
 * Song permissions of the current user, read from ChurchTools (`GET /api/permissions/global`,
 * `churchservice["view songcategory"]` / `["edit songcategory"]`, both lists of song category ids)
 * and cached per user for a few minutes.
 *
 * The song store is shared by all users of the app, so every route checks them:
 * - "view songcategory" (or edit) for a category: see and download its files (list, sync, pull, browser download)
 * - "edit songcategory" for a category: upload its files to ChurchTools; any edit right: upload into the store
 */

const ACCESS_TTL_MS = 5 * 60_000;
const CACHE_KEY = Symbol.for('event-song-downloader.songAccess');

export interface SongPermissions {
  /** Category ids the user may view (includes the editable ones). */
  view: number[];
  /** Category ids the user may edit. */
  edit: number[];
}

interface CacheEntry {
  until: number;
  permissions: SongPermissions;
}

function cache(): Map<number, CacheEntry> {
  const g = globalThis as unknown as Record<symbol, Map<number, CacheEntry> | undefined>;
  return (g[CACHE_KEY] ??= new Map());
}

const ids = (value: unknown): number[] =>
  Array.isArray(value) ? value.filter((v): v is number => typeof v === 'number' && Number.isInteger(v)) : [];

async function loadPermissions(client: ChurchToolsClient): Promise<SongPermissions> {
  const raw = await client.get<{ churchservice?: Record<string, unknown> }>('/permissions/global');
  const service = raw?.churchservice ?? {};
  const edit = ids(service['edit songcategory']);
  const view = [...new Set([...ids(service['view songcategory']), ...edit])];
  // With an expired login ChurchTools does not answer 401 here but 200 with the (empty) rights of the anonymous
  // user (id -1). That must lead to the login page, not count as "no permission" (and be cached as such).
  if (view.length === 0) {
    const { id } = await fetchWhoAmI(client);
    if (typeof id !== 'number' || id <= 0) throw new HttpError(401, 'unauthenticated');
  }
  return { view, edit };
}

/**
 * Returns the user's song permissions; 403 if the user may not see any song category.
 * `fresh`: skip the cache, i.e. also verify that the ChurchTools session is still valid.
 */
export async function requireSongAccess(client: ChurchToolsClient, user: SessionUser, { fresh = false } = {}): Promise<SongPermissions> {
  const cached = cache().get(user.id);
  let permissions = !fresh && cached && cached.until > Date.now() ? cached.permissions : undefined;
  if (!permissions) {
    try {
      permissions = await loadPermissions(client);
    } catch (err) {
      if (getStatus(err) === 403) throw new HttpError(403, (m) => m.noSongViewPermission);
      throw err; // 401 is handled by withChurchTools
    }
    cache().set(user.id, { until: Date.now() + ACCESS_TTL_MS, permissions });
  }
  if (permissions.view.length === 0) throw new HttpError(403, (m) => m.noSongViewPermission);
  return permissions;
}

/** Files of unknown category (e.g. uploaded into the store) are visible to everybody with song access. */
export const canViewCategory = (p: SongPermissions, categoryId: number | null | undefined): boolean =>
  categoryId == null || p.view.includes(categoryId);

export const canEditCategory = (p: SongPermissions, categoryId: number | null | undefined): boolean =>
  categoryId != null && p.edit.includes(categoryId);

/** Uploading into the store needs the edit right for at least one song category. */
export const canUploadToStore = (p: SongPermissions): boolean => p.edit.length > 0;

/** Forces the next request of the user to check ChurchTools again (e.g. after a 401 in the sync job). */
export function forgetSongAccess(userId: number): void {
  cache().delete(userId);
}

/**
 * CSRF protection for multipart requests (they cannot be limited to `application/json`):
 * the browser's `Origin` must be this app's host, and `Sec-Fetch-Site` (if sent) same-origin.
 */
export function requireSameOrigin(request: Request): void {
  const forbidden = () => new HttpError(403, (m) => m.foreignOrigin);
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
