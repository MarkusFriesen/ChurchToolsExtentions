import { createHash, randomBytes } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Locale } from '@/i18n/config';
import type { SyncJobState, SyncSettings } from '@/lib/syncTypes';
import { getSongsDir } from '../config';
import { HttpError } from '../http';

/**
 * Server-side song store: a flat directory (SONGS_DIR) with the song files, like the output
 * folder of the old C# DownloadAllSongBeamerFiles tool. Metadata lives in the hidden
 * subdirectory `.songsync/`:
 *
 * - `manifest.json`  per local file: ChurchTools ids/names, `meta.modifiedDate`, size and SHA-256
 *                    at download time (successor of the C# `lastFetch.json`)
 * - `catalog.json`   the last ChurchTools listing (all files of all arrangements)
 * - `settings.json`  small settings (file extensions)
 * - `last-job.json`  result of the last synchronization
 *
 * The JSON files are cached in memory (one Node process owns the store) and written atomically.
 */

const META_DIR = '.songsync';
const TMP_DIR = 'tmp';
export const DEFAULT_EXTENSIONS = ['.sng'];
const MAX_NAME_LENGTH = 180;

// --- types ---------------------------------------------------------------------------

/** A file of a song arrangement in ChurchTools. */
export interface RemoteFile {
  /** File name in ChurchTools. */
  name: string;
  fileId: number | null;
  fileUrl: string;
  modifiedDate: string | null;
  size: number | null;
  songId: number;
  songName: string;
  arrangementId: number;
  arrangementName: string;
  category: string | null;
  categoryId: number | null;
}

export interface ManifestEntry {
  /** Local file name (also the manifest key). */
  name: string;
  /** File name in ChurchTools. */
  remoteName: string;
  songId: number;
  songName: string;
  arrangementId: number;
  arrangementName: string;
  category: string | null;
  categoryId: number | null;
  fileId: number | null;
  fileUrl: string;
  /** ChurchTools `meta.modifiedDate` of the downloaded version. */
  modifiedDate: string | null;
  /** Size, SHA-256 and mtime of the file as written by the app. */
  size: number;
  sha256: string;
  mtimeMs: number;
  syncedAt: string;
}

interface Manifest {
  version: 1;
  files: Record<string, ManifestEntry>;
}

export interface Catalog {
  version: 1;
  fetchedAt: string | null;
  files: RemoteFile[];
}

export interface LocalFile {
  name: string;
  size: number;
  mtimeMs: number;
}

interface StoreState {
  dir: string;
  manifest?: Manifest;
  catalog?: Catalog;
  settings?: SyncSettings;
  lastJob?: StoredSyncJob | null;
  hashCache: Map<string, { size: number; mtimeMs: number; sha256: string }>;
  lock: Promise<unknown>;
  saves: Map<string, Promise<unknown>>;
  /** Incremented on every change; used to invalidate derived caches. */
  version: number;
}

// --- state (kept on globalThis: shared by all route bundles and survives dev HMR) -----

const STATE_KEY = Symbol.for('event-song-downloader.songStore');

function state(): StoreState {
  const g = globalThis as unknown as Record<symbol, StoreState | undefined>;
  const dir = getSongsDir();
  let s = g[STATE_KEY];
  if (!s || s.dir !== dir) {
    s = { dir, hashCache: new Map(), lock: Promise.resolve(), saves: new Map(), version: 0 };
    g[STATE_KEY] = s;
  }
  return s;
}

export const storeDir = (): string => state().dir;
export const storeVersion = (): number => state().version;
const touch = (): void => {
  state().version++;
};
const metaFile = (file: string): string => path.join(/*turbopackIgnore: true*/ storeDir(), META_DIR, file);

/** Serializes store mutations (file writes + manifest updates) of per-file actions. */
export function withStoreLock<T>(fn: () => Promise<T>): Promise<T> {
  const s = state();
  const run = s.lock.then(fn, fn);
  s.lock = run.catch(() => undefined);
  return run;
}

export async function ensureStore(): Promise<void> {
  try {
    await fs.mkdir(path.join(/*turbopackIgnore: true*/ storeDir(), META_DIR, TMP_DIR), { recursive: true });
  } catch (err) {
    console.error(`[songs] cannot create store directory: ${(err as NodeJS.ErrnoException).code ?? 'unknown error'}`);
    throw new HttpError(500, (m) => m.storeDirNotCreatable);
  }
}

// --- JSON persistence ----------------------------------------------------------------

async function readJson<T>(file: string): Promise<T | undefined> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error(`[songs] cannot read ${path.basename(file)}, starting fresh: ${(err as Error).message}`);
    }
    return undefined;
  }
}

const tmpPath = (): string => path.join(/*turbopackIgnore: true*/ storeDir(), META_DIR, TMP_DIR, `${Date.now()}-${randomBytes(6).toString('hex')}.tmp`);

/** Writes via a temp file + rename, so readers never see half-written files. */
async function writeAtomic(target: string, data: string | Uint8Array): Promise<void> {
  await ensureStore();
  const tmp = tmpPath();
  try {
    await fs.writeFile(tmp, data);
    await fs.rename(tmp, target);
  } catch (err) {
    await fs.rm(tmp, { force: true }).catch(() => undefined);
    throw err;
  }
}

/**
 * Queues a write of a metadata file. `serialize` runs when the write starts, so a queued
 * write always stores the latest in-memory state and writes never overtake each other.
 */
function persist(file: string, serialize: () => unknown): Promise<void> {
  const s = state();
  const previous = s.saves.get(file) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(() => writeAtomic(metaFile(file), JSON.stringify(serialize())));
  s.saves.set(file, next);
  return next;
}

// --- manifest ------------------------------------------------------------------------

async function manifest(): Promise<Manifest> {
  const s = state();
  if (!s.manifest) {
    const loaded = await readJson<Manifest>(metaFile('manifest.json'));
    s.manifest = loaded?.version === 1 && loaded.files && typeof loaded.files === 'object' ? loaded : { version: 1, files: {} };
  }
  return s.manifest;
}

export async function getManifestEntries(): Promise<Record<string, ManifestEntry>> {
  return (await manifest()).files;
}

export async function setManifestEntry(entry: ManifestEntry): Promise<void> {
  (await manifest()).files[entry.name] = entry;
  touch();
}

export async function saveManifest(): Promise<void> {
  const m = await manifest();
  await persist('manifest.json', () => m);
}

// --- catalog (last ChurchTools listing) ----------------------------------------------

export async function getCatalog(): Promise<Catalog> {
  const s = state();
  if (!s.catalog) {
    const loaded = await readJson<Catalog>(metaFile('catalog.json'));
    s.catalog = loaded?.version === 1 && Array.isArray(loaded.files) ? loaded : { version: 1, fetchedAt: null, files: [] };
  }
  return s.catalog;
}

export async function saveCatalog(files: RemoteFile[], fetchedAt: string): Promise<void> {
  const s = state();
  s.catalog = { version: 1, fetchedAt, files };
  touch();
  const catalog = s.catalog;
  await persist('catalog.json', () => catalog);
}

/** Replaces the files of one song in the catalog (after a per-file action fetched it fresh). */
export async function updateCatalogSong(songId: number, files: RemoteFile[]): Promise<void> {
  const catalog = await getCatalog();
  const others = catalog.files.filter((f) => f.songId !== songId);
  await saveCatalog([...others, ...files], catalog.fetchedAt ?? new Date().toISOString());
}

// --- settings ------------------------------------------------------------------------

const EXTENSION_PATTERN = /^\.[a-z0-9]{1,10}$/;
export const MAX_EXTENSIONS = 10;

export function normalizeExtensions(raw: unknown): string[] {
  if (!Array.isArray(raw)) throw new HttpError(400, (m) => m.invalidExtensions);
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') throw new HttpError(400, (m) => m.invalidExtensions);
    let ext = item.trim().toLowerCase();
    if (ext && !ext.startsWith('.')) ext = `.${ext}`;
    if (!EXTENSION_PATTERN.test(ext)) throw new HttpError(400, (m) => m.invalidExtension(item.slice(0, 20)));
    if (!result.includes(ext)) result.push(ext);
  }
  if (result.length < 1 || result.length > MAX_EXTENSIONS) {
    throw new HttpError(400, (m) => m.extensionCount(MAX_EXTENSIONS));
  }
  return result;
}

export async function getSettings(): Promise<SyncSettings> {
  const s = state();
  if (!s.settings) {
    const loaded = await readJson<SyncSettings>(metaFile('settings.json'));
    let extensions = DEFAULT_EXTENSIONS;
    try {
      if (loaded?.extensions) extensions = normalizeExtensions(loaded.extensions);
    } catch {
      // invalid file: keep defaults
    }
    s.settings = { extensions };
  }
  return s.settings;
}

export async function saveSettings(settings: SyncSettings): Promise<SyncSettings> {
  const s = state();
  s.settings = { extensions: normalizeExtensions(settings.extensions) };
  touch();
  const saved = s.settings;
  await persist('settings.json', () => saved);
  return saved;
}

export function matchesExtension(name: string, extensions: readonly string[]): boolean {
  const ext = path.extname(name).toLowerCase();
  return ext !== '' && extensions.includes(ext);
}

// --- last job ------------------------------------------------------------------------

/**
 * A text of a synchronization job, rendered in every language when it is produced (the job runs without a request),
 * so each user later sees it in their own language. A plain string is the same in all languages (texts from
 * ChurchTools, results saved before the app was translated).
 */
export type JobText = string | Record<Locale, string>;

/** A synchronization job as kept in memory and in `last-job.json`; the API answers it as a `SyncJobState`. */
export type StoredSyncJob = Omit<SyncJobState, 'warnings' | 'error'> & { warnings: JobText[]; error: JobText | null };

export async function getLastJob(): Promise<StoredSyncJob | null> {
  const s = state();
  if (s.lastJob === undefined) s.lastJob = (await readJson<StoredSyncJob>(metaFile('last-job.json'))) ?? null;
  return s.lastJob;
}

export async function saveLastJob(job: StoredSyncJob): Promise<void> {
  const s = state();
  s.lastJob = job;
  await persist('last-job.json', () => job);
}

// --- file names ----------------------------------------------------------------------

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i;

/**
 * Maps a ChurchTools file name to a safe local file name (no path separators, no characters
 * that are invalid on Windows, no leading dot, NFC normalized). Returns null if nothing is left.
 */
export function toLocalName(raw: string): string | null {
  let name = raw
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, '_')
    .trim()
    .replace(/^\.+/, '')
    .replace(/[. ]+$/, '');
  if (name.length > MAX_NAME_LENGTH) {
    const ext = path.extname(name).slice(0, 12);
    name = name.slice(0, MAX_NAME_LENGTH - ext.length).trimEnd() + ext;
  }
  if (WINDOWS_RESERVED.test(name)) name = `_${name}`;
  return name && name !== '.' && name !== '..' ? name : null;
}

/** Validates a file name sent by the browser; it must already be a safe local name. */
export function parseLocalName(raw: unknown): string {
  if (typeof raw !== 'string' || !raw || raw.length > 400) throw new HttpError(400, (m) => m.invalidFileName);
  const name = toLocalName(raw);
  if (!name || name !== raw) throw new HttpError(400, (m) => m.invalidFileName);
  return name;
}

/** Absolute path of a song file; guards against path traversal. */
export function songFilePath(name: string): string {
  const dir = storeDir();
  const full = path.resolve(/*turbopackIgnore: true*/ dir, name);
  if (path.dirname(full) !== dir || path.basename(full) !== name || name.startsWith('.')) {
    throw new HttpError(400, (m) => m.invalidFileName);
  }
  return full;
}

// --- song files ----------------------------------------------------------------------

export const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/** Lists the song files in the store with one of the given extensions. */
export async function listLocalFiles(extensions: readonly string[]): Promise<LocalFile[]> {
  await ensureStore();
  const dir = storeDir();
  const entries = await fs.readdir(/*turbopackIgnore: true*/ dir, { withFileTypes: true });
  const names = entries.filter((e) => e.isFile() && !e.name.startsWith('.') && matchesExtension(e.name, extensions)).map((e) => e.name);
  const files = await Promise.all(
    names.map(async (name) => {
      try {
        const stat = await fs.stat(path.join(/*turbopackIgnore: true*/ dir, name));
        return { name, size: stat.size, mtimeMs: stat.mtimeMs };
      } catch {
        return null; // deleted meanwhile
      }
    }),
  );
  return files.filter((f): f is LocalFile => f !== null);
}

export async function statLocalFile(name: string): Promise<LocalFile | null> {
  try {
    const stat = await fs.stat(songFilePath(name));
    return stat.isFile() ? { name, size: stat.size, mtimeMs: stat.mtimeMs } : null;
  } catch {
    return null;
  }
}

async function localHash(file: LocalFile): Promise<string> {
  const cache = state().hashCache;
  const cached = cache.get(file.name);
  if (cached && cached.size === file.size && cached.mtimeMs === file.mtimeMs) return cached.sha256;
  const hash = sha256(await fs.readFile(songFilePath(file.name)));
  cache.set(file.name, { size: file.size, mtimeMs: file.mtimeMs, sha256: hash });
  return hash;
}

/**
 * True if the local file still has the content recorded in the manifest. Size + mtime equal
 * to what the app wrote count as unchanged (like rsync); otherwise the content hash decides.
 */
export async function isUnchangedSinceSync(file: LocalFile, entry: ManifestEntry | undefined): Promise<boolean> {
  if (!entry) return false;
  if (file.size !== entry.size) return false;
  if (file.mtimeMs === entry.mtimeMs) return true;
  try {
    return (await localHash(file)) === entry.sha256;
  } catch {
    return false;
  }
}

export async function readSongFile(name: string): Promise<Uint8Array> {
  try {
    return await fs.readFile(songFilePath(name));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') throw new HttpError(404, (m) => m.fileNotInStore(name));
    throw err;
  }
}

/** Writes a song file atomically and returns what the manifest needs. */
export async function writeSongFile(name: string, bytes: Uint8Array): Promise<{ size: number; mtimeMs: number; sha256: string }> {
  const target = songFilePath(name);
  await writeAtomic(target, bytes);
  const stat = await fs.stat(target);
  const hash = sha256(bytes);
  state().hashCache.set(name, { size: stat.size, mtimeMs: stat.mtimeMs, sha256: hash });
  touch();
  return { size: stat.size, mtimeMs: stat.mtimeMs, sha256: hash };
}

/** Number and total size of the local song files with the configured extensions. */
export async function storeStats(extensions: readonly string[]): Promise<{ fileCount: number; totalBytes: number }> {
  const files = await listLocalFiles(extensions);
  return { fileCount: files.length, totalBytes: files.reduce((sum, f) => sum + f.size, 0) };
}
