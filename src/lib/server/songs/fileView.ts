import { FILE_STATUSES, type FileStatus, type SongFileRow, type SongFilesPage, type StatusCounts, type SyncOverview } from '@/lib/syncTypes';
import { HttpError } from '../http';
import { canEditCategory, canUploadToStore, canViewCategory, type SongPermissions } from './permissions';
import { remoteDiffers } from './manifestEntry';
import { groupRemote, sameName } from './remoteFiles';
import * as store from './store';
import type { LocalFile, ManifestEntry, RemoteFile } from './store';
import { getJobState } from './sync';

/** The file view: the local store compared with the last ChurchTools listing. */

const ROWS_TTL_MS = 3_000;
export const MAX_PAGE_SIZE = 200;

const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true });

// --- overview ------------------------------------------------------------------------

export async function getOverview(permissions: SongPermissions): Promise<SyncOverview> {
  const settings = await store.getSettings();
  const [stats, catalog, job] = await Promise.all([
    store.storeStats(settings.extensions),
    store.getCatalog(),
    getJobState(),
  ]);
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

async function computeStatus(
  local: LocalFile | undefined,
  remote: RemoteFile | undefined,
  entry: ManifestEntry | undefined,
): Promise<FileStatus> {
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
  if (status !== null && !FILE_STATUSES.includes(status as FileStatus))
    throw new HttpError(400, (m) => m.invalidStatusFilter);
  const offset = Number(url.searchParams.get('offset') ?? 0);
  const limit = Number(url.searchParams.get('limit') ?? 100);
  if (!Number.isInteger(offset) || offset < 0 || offset > 10_000_000) throw new HttpError(400, (m) => m.invalidOffset);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE)
    throw new HttpError(400, (m) => m.invalidLimit(MAX_PAGE_SIZE));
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
