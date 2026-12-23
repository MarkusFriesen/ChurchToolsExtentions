import { createHash } from 'node:crypto';
import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import type { SessionUser } from '@/lib/types';
import { fetchWhoAmI, getStatus } from '../churchtools';
import { cached, markChanged } from '../ctCache';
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

export const ACCESS_TTL_MS = 5 * 60_000;

export interface SongPermissions {
  /** Category ids the user may view (includes the editable ones). */
  view: number[];
  /** Category ids the user may edit. */
  edit: number[];
}

interface Access {
  permissions: SongPermissions;
  /** Equal for users with the same permissions for services, songs and calendars. */
  fingerprint: string;
}

const cacheKey = (userId: number) => `permissions:${userId}:`;

const ids = (value: unknown): number[] =>
  Array.isArray(value) ? value.filter((v): v is number => typeof v === 'number' && Number.isInteger(v)) : [];

async function loadPermissions(client: ChurchToolsClient): Promise<Access> {
  const raw = await client.get<{ churchservice?: Record<string, unknown>; churchcal?: unknown }>('/permissions/global');
  const service = raw?.churchservice ?? {};
  const edit = ids(service['edit songcategory']);
  const view = [...new Set([...ids(service['view songcategory']), ...edit])];
  // With an expired login ChurchTools does not answer 401 here but 200 with the (empty) rights of the anonymous
  // user (id -1). That must lead to the login page, not count as "no permission" (and be cached as such).
  if (view.length === 0) {
    const { id } = await fetchWhoAmI(client);
    if (typeof id !== 'number' || id <= 0) throw new HttpError(401, 'unauthenticated');
  }
  const relevant = JSON.stringify([service, raw?.churchcal ?? null], (_, v: unknown) => (Array.isArray(v) ? [...v].sort() : v));
  return { permissions: { view, edit }, fingerprint: createHash('sha256').update(relevant).digest('base64url') };
}

async function readAccess(client: ChurchToolsClient, user: SessionUser): Promise<Access> {
  return (await cached(cacheKey(user.id), () => loadPermissions(client), { refreshMs: ACCESS_TTL_MS })).value;
}

/** Equal for users who have the same permissions for services, songs and calendars; null if they cannot be read. */
export async function permissionFingerprint(client: ChurchToolsClient, user: SessionUser): Promise<string | null> {
  try {
    return (await readAccess(client, user)).fingerprint;
  } catch (err) {
    const status = getStatus(err);
    if (status === 401 || status === 429) throw err;
    return null;
  }
}

/**
 * Returns the user's song permissions; 403 if the user may not see any song category.
 * `fresh`: skip the cache, i.e. also verify that the ChurchTools session is still valid.
 */
export async function requireSongAccess(client: ChurchToolsClient, user: SessionUser, { fresh = false } = {}): Promise<SongPermissions> {
  if (fresh) forgetSongAccess(user.id);
  let permissions: SongPermissions;
  try {
    ({ permissions } = await readAccess(client, user));
  } catch (err) {
    if (getStatus(err) === 403) throw new HttpError(403, (m) => m.noSongViewPermission);
    throw err; // 401 is handled by withChurchTools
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
  markChanged(cacheKey(userId));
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
