import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import type { CookieJar } from 'tough-cookie';
import { FILE_STATUSES, type FileStatus, type SongFileRow, type SongFilesPage, type StatusCounts, type SyncOverview, type UploadResult } from '@/lib/syncTypes';
import { describeError, getCtErrorMessage, getStatus } from '../churchtools';
import { downloadChurchToolsFile, resolveChurchToolsUrl } from '../download';
import { HttpError } from '../http';
import { songFilesChanged } from '../serviceData';
import { fetchSongFiles } from './catalog';
import * as store from './store';
import type { LocalFile, ManifestEntry, RemoteFile } from './store';
import { canEditCategory, canUploadToStore, canViewCategory, type SongPermissions } from './access';
import { assertNoSyncRunning, getJobState, remoteDiffers } from './sync';

/** The file view (local store vs. last ChurchTools listing) and the per-file actions. */

const ROWS_TTL_MS = 3_000;
export const MAX_PAGE_SIZE = 200;
const UPLOAD_TIMEOUT_MS = 60_000;

const sameName = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true });

// --- overview ------------------------------------------------------------------------

export async function getOverview(permissions: SongPermissions): Promise<SyncOverview> {
  const settings = await store.getSettings();
  const [stats, catalog, job] = await Promise.all([store.storeStats(settings.extensions), store.getCatalog(), getJobState()]);
  // the per-status summary is skipped while a job runs (the page shows the job's progress then)
  const counts = job?.status === 'running' ? null : countRows(visibleRows((await getRows()).rows, permissions));
  return {
    store: { dir: store.storeDir(), ...stats },
    settings,
    catalog: {
      fetchedAt: catalog.fetchedAt,
      fileCount: catalog.files.filter((f) => store.matchesExtension(f.name, settings.extensions)).length,
    },
    job,
    counts,
    permissions: { canUpload: canUploadToStore(permissions) },
  };
}

// --- rows ----------------------------------------------------------------------------

/** A row as cached for all users; `toRow` turns it into the user's view. */
interface IndexedRow extends Omit<SongFileRow, 'canPush'> {
  /** Lower-case text for the search. */
  haystack: string;
  categoryId: number | null;
  /** The local file could be uploaded (arrangement known, local version differs). */
  pushable: boolean;
}

interface RemoteGroup {
  first: RemoteFile;
  localName: string;
  count: number;
}

const ROWS_KEY = Symbol.for('event-song-downloader.songRows');
interface RowsCache {
  version: number;
  at: number;
  rows: IndexedRow[];
  fetchedAt: string | null;
}

function rowsCache(): { current: RowsCache | null } {
  const g = globalThis as unknown as Record<symbol, { current: RowsCache | null } | undefined>;
  return (g[ROWS_KEY] ??= { current: null });
}

/** Remote files with a configured extension, grouped by (case-insensitive) local name. */
function groupRemote(files: RemoteFile[], extensions: readonly string[]): Map<string, RemoteGroup> {
  const groups = new Map<string, RemoteGroup>();
  for (const file of files) {
    if (!store.matchesExtension(file.name, extensions)) continue;
    const localName = store.toLocalName(file.name);
    if (!localName) continue;
    const key = localName.toLowerCase();
    const group = groups.get(key);
    if (group) group.count++;
    else groups.set(key, { first: file, localName, count: 1 });
  }
  return groups;
}

async function computeStatus(local: LocalFile | undefined, remote: RemoteFile | undefined, entry: ManifestEntry | undefined): Promise<FileStatus> {
  if (!remote) return 'local-only';
  if (!local) return 'remote-only';
  if (!entry) return 'local-changed'; // e.g. uploaded into the store: differs from what we know
  const localChanged = !(await store.isUnchangedSinceSync(local, entry));
  const remoteChanged = remoteDiffers(entry, remote);
  if (localChanged && remoteChanged) return 'conflict';
  if (localChanged) return 'local-changed';
  if (remoteChanged) return 'remote-newer';
  return 'in-sync';
}

async function buildRows(): Promise<{ rows: IndexedRow[]; fetchedAt: string | null }> {
  const settings = await store.getSettings();
  const [catalog, manifest, localFiles] = await Promise.all([
    store.getCatalog(),
    store.getManifestEntries(),
    store.listLocalFiles(settings.extensions),
  ]);
  const remoteByKey = groupRemote(catalog.files, settings.extensions);
  const localByKey = new Map(localFiles.map((f) => [f.name.toLowerCase(), f]));
  const keys = new Set([...remoteByKey.keys(), ...localByKey.keys()]);

  const rows: IndexedRow[] = [];
  for (const key of keys) {
    const group = remoteByKey.get(key);
    const remote = group?.first;
    const local = localByKey.get(key);
    const name = local?.name ?? group!.localName;
    const entry = manifest[name];
    const status = await computeStatus(local, remote, entry);
    const info = remote ?? entry;
    const row: IndexedRow = {
      name,
      status,
      songId: info?.songId ?? null,
      songName: info?.songName ?? null,
      arrangementId: info?.arrangementId ?? null,
      arrangementName: info?.arrangementName ?? null,
      category: info?.category ?? null,
      local: local ? { size: local.size, modifiedAt: new Date(local.mtimeMs).toISOString() } : null,
      remote: remote ? { fileId: remote.fileId, size: remote.size, modifiedDate: remote.modifiedDate } : null,
      syncedVersion: entry?.modifiedDate ?? null,
      remoteCount: group?.count ?? 0,
      haystack: '',
      categoryId: info?.categoryId ?? null,
      pushable: !!local && !!info && (status === 'local-changed' || status === 'conflict' || status === 'local-only'),
    };
    row.haystack = [row.name, row.songName, row.arrangementName, row.category].filter(Boolean).join(' ').toLowerCase();
    rows.push(row);
  }
  rows.sort((a, b) => collator.compare(a.name, b.name));
  return { rows, fetchedAt: catalog.fetchedAt };
}

async function getRows(): Promise<{ rows: IndexedRow[]; fetchedAt: string | null }> {
  const cache = rowsCache();
  const version = store.storeVersion();
  const cached = cache.current;
  if (cached && cached.version === version && Date.now() - cached.at < ROWS_TTL_MS) return cached;
  const built = await buildRows();
  cache.current = { version, at: Date.now(), ...built };
  return built;
}

/** The row as the user sees it: "upload" only with the edit right for the song's category. */
function toRow(indexed: IndexedRow, permissions: SongPermissions): SongFileRow {
  const { haystack, categoryId, pushable, ...row } = indexed;
  void haystack;
  return { ...row, canPush: pushable && canEditCategory(permissions, categoryId) };
}

/** Files of categories the user may not view are hidden. */
const visibleRows = (rows: IndexedRow[], permissions: SongPermissions): IndexedRow[] =>
  rows.filter((r) => canViewCategory(permissions, r.categoryId));

function countRows(rows: IndexedRow[]): StatusCounts {
  const counts = Object.fromEntries([['all', rows.length], ...FILE_STATUSES.map((s) => [s, 0])]) as StatusCounts;
  for (const row of rows) counts[row.status]++;
  return counts;
}

export interface FileQuery {
  q: string;
  status: FileStatus | null;
  offset: number;
  limit: number;
}

export function parseFileQuery(url: URL): FileQuery {
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 200);
  const rawStatus = url.searchParams.get('status');
  const status = rawStatus && rawStatus !== 'all' ? rawStatus : null;
  if (status !== null && !FILE_STATUSES.includes(status as FileStatus)) throw new HttpError(400, (m) => m.invalidStatusFilter);
  const offset = Number(url.searchParams.get('offset') ?? 0);
  const limit = Number(url.searchParams.get('limit') ?? 100);
  if (!Number.isInteger(offset) || offset < 0 || offset > 10_000_000) throw new HttpError(400, (m) => m.invalidOffset);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) throw new HttpError(400, (m) => m.invalidLimit(MAX_PAGE_SIZE));
  return { q, status: status as FileStatus | null, offset, limit };
}

export async function querySongFiles(query: FileQuery, permissions: SongPermissions): Promise<SongFilesPage> {
  const { rows, fetchedAt } = await getRows();
  const visible = visibleRows(rows, permissions);
  const terms = query.q.toLowerCase().split(/\s+/).filter(Boolean);
  const searched = terms.length ? visible.filter((r) => terms.every((t) => r.haystack.includes(t))) : visible;
  const filtered = query.status ? searched.filter((r) => r.status === query.status) : searched;
  return {
    total: filtered.length,
    offset: query.offset,
    items: filtered.slice(query.offset, query.offset + query.limit).map((r) => toRow(r, permissions)),
    counts: countRows(searched),
    catalogFetchedAt: fetchedAt,
  };
}

export async function getRow(name: string, permissions: SongPermissions): Promise<SongFileRow | null> {
  rowsCache().current = null;
  const { rows } = await getRows();
  const row = rows.find((r) => sameName(r.name, name));
  return row && canViewCategory(permissions, row.categoryId) ? toRow(row, permissions) : null;
}

// --- per-file actions ----------------------------------------------------------------

/** The first ChurchTools file (last listing) that maps to the local name. */
async function findRemote(name: string): Promise<RemoteFile | undefined> {
  const settings = await store.getSettings();
  return groupRemote((await store.getCatalog()).files, settings.extensions).get(name.toLowerCase())?.first;
}

/** Song category of a stored or listed file (null: unknown, e.g. uploaded into the store). */
async function fileCategory(name: string): Promise<number | null> {
  const remote = await findRemote(name);
  if (remote) return remote.categoryId ?? null;
  const entries = await store.getManifestEntries();
  const entry = entries[name] ?? Object.values(entries).find((e) => sameName(e.name, name));
  return entry?.categoryId ?? null;
}

const noViewRight = () => new HttpError(403, (m) => m.noCategoryViewRight);
const noEditRight = () => new HttpError(403, (m) => m.noCategoryEditRight);

/** Download to the browser: needs the view right for the file's category. */
export async function assertCanDownload(name: string, permissions: SongPermissions): Promise<void> {
  if (!canViewCategory(permissions, await fileCategory(name))) throw noViewRight();
}

function toManifest(name: string, remote: RemoteFile, written: { size: number; mtimeMs: number; sha256: string }): ManifestEntry {
  return {
    name,
    remoteName: remote.name,
    songId: remote.songId,
    songName: remote.songName,
    arrangementId: remote.arrangementId,
    arrangementName: remote.arrangementName,
    category: remote.category,
    categoryId: remote.categoryId,
    fileId: remote.fileId,
    fileUrl: remote.fileUrl,
    modifiedDate: remote.modifiedDate,
    size: written.size,
    sha256: written.sha256,
    mtimeMs: written.mtimeMs,
    syncedAt: new Date().toISOString(),
  };
}

/** Reloads the song from ChurchTools and returns the arrangement file matching `name`. */
async function refreshSong(client: ChurchToolsClient, songId: number, arrangementId: number, name: string): Promise<{ fresh: RemoteFile[]; match?: RemoteFile }> {
  let fresh: RemoteFile[];
  try {
    fresh = await fetchSongFiles(client, songId);
  } catch (err) {
    if (getStatus(err) === 404) {
      await store.updateCatalogSong(songId, []);
      throw new HttpError(404, (m) => m.songGone);
    }
    throw err;
  }
  await store.updateCatalogSong(songId, fresh);
  const sameFile = (f: RemoteFile) => sameName(store.toLocalName(f.name) ?? '', name);
  const match = fresh.find((f) => f.arrangementId === arrangementId && sameFile(f)) ?? fresh.find(sameFile);
  return { fresh, match };
}

/** Downloads one file from ChurchTools into the store (overwrites local changes). */
export async function pullFile(client: ChurchToolsClient, jar: CookieJar, name: string, permissions: SongPermissions): Promise<SongFileRow | null> {
  assertNoSyncRunning();
  const known = await findRemote(name);
  if (!known) throw new HttpError(404, (m) => m.fileNotInList(name));
  if (!canViewCategory(permissions, known.categoryId)) throw noViewRight();
  const { match } = await refreshSong(client, known.songId, known.arrangementId, name);
  if (!match) throw new HttpError(404, (m) => m.fileGoneInChurchTools(name));

  const { bytes } = await downloadChurchToolsFile(jar, resolveChurchToolsUrl(match.fileUrl), { name: match.name, timeoutMs: UPLOAD_TIMEOUT_MS });
  await store.withStoreLock(async () => {
    const written = await store.writeSongFile(name, bytes);
    await store.setManifestEntry(toManifest(name, match, written));
    await store.saveManifest();
  });
  return getRow(name, permissions);
}

/** `GET /api/files/song_arrangement/{id}`: the arrangement's files incl. their ids (the song listing has none). */
export async function arrangementFiles(client: ChurchToolsClient, arrangementId: number): Promise<{ id: number; name: string }[]> {
  let raw: unknown;
  try {
    raw = await client.get<unknown>(`/files/song_arrangement/${arrangementId}`);
  } catch (err) {
    if (getStatus(err) === 404) throw new HttpError(404, (m) => m.arrangementGone);
    throw err;
  }
  const files = Array.isArray(raw) ? (raw as { id?: unknown; name?: unknown }[]) : [];
  return files
    .filter((f) => typeof f?.id === 'number' && f.id > 0 && typeof f.name === 'string')
    .map((f) => ({ id: f.id as number, name: f.name as string }));
}

/** Ids of the files in an upload response (`{ data: CtFile[] }`, already unwrapped by the client). */
function uploadedIds(response: unknown): Set<number> {
  const files = Array.isArray(response) ? (response as { id?: unknown }[]) : [];
  return new Set(files.map((f) => f?.id).filter((id): id is number => typeof id === 'number'));
}

/**
 * Uploads a file to a ChurchTools arrangement and removes its previous versions there (ChurchTools has no
 * "replace file" endpoint): `POST /api/files/song_arrangement/{id}` with multipart `files[]`, then
 * `DELETE /api/files/{oldId}`. All writes send the CSRF token.
 */
export async function replaceArrangementFile(
  client: ChurchToolsClient,
  arrangementId: number,
  fileName: string,
  bytes: Uint8Array,
  previousIds: number[],
): Promise<{ newIds: Set<number>; deleteFailed: boolean }> {
  client.setLoadCSRFForAPI(); // put/patch/deleteApi() only send the CSRF token with this flag
  const form = new FormData();
  form.append('files[]', new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' }), fileName);
  let newIds: Set<number>;
  try {
    newIds = uploadedIds(await client.post(`/files/song_arrangement/${arrangementId}`, form, { timeout: UPLOAD_TIMEOUT_MS }));
  } catch (err) {
    if (getStatus(err) === 401) throw err;
    if (getStatus(err) === 403) throw new HttpError(403, (m) => m.noFileEditPermission);
    console.error(`[songs] upload failed: ${describeError(err)}`);
    const detail = getCtErrorMessage(err);
    throw new HttpError(502, (m) => m.uploadFailed(detail ?? null));
  }

  let deleteFailed = false;
  try {
    for (const id of previousIds) {
      if (newIds.has(id)) continue;
      try {
        await client.deleteApi(`/files/${id}`);
      } catch (err) {
        if (getStatus(err) === 401) throw err;
        console.error(`[songs] delete of the previous file failed: ${describeError(err)}`);
        deleteFailed = true;
      }
    }
  } finally {
    songFilesChanged(); // the new file is there in any case
  }
  return { newIds, deleteFailed };
}

/** Uploads the local file to its ChurchTools arrangement, replacing the version there. */
export async function pushFile(client: ChurchToolsClient, name: string, permissions: SongPermissions): Promise<SongFileRow | null> {
  assertNoSyncRunning();
  const local = await store.statLocalFile(name);
  if (!local) throw new HttpError(404, (m) => m.fileNotInStore(name));
  const entry = (await store.getManifestEntries())[name];
  const remote = await findRemote(name);
  if (!remote && !entry) throw new HttpError(400, (m) => m.noArrangementKnown(name));
  const remoteName = remote ? remote.name : entry.remoteName;
  const { songId, arrangementId } = remote ?? entry;
  if (!canEditCategory(permissions, (remote ?? entry).categoryId)) throw noEditRight();

  const previous = (await arrangementFiles(client, arrangementId)).filter((f) => sameName(store.toLocalName(f.name) ?? '', name));
  const bytes = await store.readSongFile(name);

  const { newIds, deleteFailed } = await replaceArrangementFile(client, arrangementId, remoteName, bytes, previous.map((f) => f.id));

  const { fresh } = await refreshSong(client, songId, arrangementId, name);
  const sameFile = (f: RemoteFile) => f.arrangementId === arrangementId && sameName(store.toLocalName(f.name) ?? '', name);
  const uploaded = fresh.find((f) => sameFile(f) && f.fileId !== null && newIds.has(f.fileId)) ?? fresh.find(sameFile);
  if (uploaded) {
    await store.withStoreLock(async () => {
      await store.setManifestEntry(toManifest(name, uploaded, { size: local.size, mtimeMs: local.mtimeMs, sha256: store.sha256(bytes) }));
      await store.saveManifest();
    });
  }
  if (deleteFailed) {
    throw new HttpError(502, (m) => m.oldVersionNotDeleted);
  }
  if (!uploaded) throw new HttpError(502, (m) => m.uploadedNotFound);
  return getRow(name, permissions);
}

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/** Saves a file uploaded from the browser into the store. */
export async function uploadToStore(rawName: string, bytes: Uint8Array, overwrite: boolean, permissions: SongPermissions): Promise<UploadResult> {
  assertNoSyncRunning();
  if (!canUploadToStore(permissions)) throw new HttpError(403, (m) => m.uploadRequiresEditRight);
  const name = store.toLocalName(rawName.split(/[\\/]/).pop() ?? ''); // some browsers send a path
  if (!name) throw new HttpError(400, (m) => m.invalidFileName);
  // replacing the file of a known song needs the edit right for that song's category
  const category = await fileCategory(name);
  if (category !== null && !canEditCategory(permissions, category)) throw noEditRight();
  const { extensions } = await store.getSettings();
  if (!store.matchesExtension(name, extensions)) {
    throw new HttpError(400, (m) => m.onlyExtensionsAllowed(extensions.join(', ')));
  }
  if (bytes.byteLength === 0) throw new HttpError(400, (m) => m.fileEmpty);
  return store.withStoreLock(async () => {
    // keep the spelling of an existing file that differs only in case
    const existing = (await store.listLocalFiles(extensions)).find((f) => sameName(f.name, name));
    if (existing && !overwrite) throw new HttpError(409, (m) => m.fileAlreadyInStore(existing.name));
    const target = existing?.name ?? name;
    await store.writeSongFile(target, bytes);
    return { name: target, replaced: !!existing };
  });
}
