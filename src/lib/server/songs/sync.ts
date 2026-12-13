import { randomUUID } from 'node:crypto';
import type { SessionUser } from '@/lib/types';
import type { SyncJobKind, SyncJobState } from '@/lib/syncTypes';
import { DEFAULT_LOCALE, LOCALES, type Locale } from '@/i18n/config';
import { messages } from '@/i18n/messages';
import { getLocaleInfo } from '@/i18n/server';
import { createChurchToolsClient, describeError, getCtErrorMessage, getStatus } from '../churchtools';
import { downloadChurchToolsFile, resolveChurchToolsUrl } from '../download';
import { HttpError, renderText, type ServerText } from '../http';
import { forgetSongAccess } from './access';
import { fetchAllSongFiles } from './catalog';
import * as store from './store';
import type { RemoteFile } from './store';

/**
 * The synchronization job (port of the C# FileSynchronizer + DownloadAllSongBeamerFiles):
 * lists all songs, picks the arrangement files with the configured extensions, warns about
 * duplicate file names and downloads only new or changed files (ChurchTools `meta.modifiedDate`
 * compared with the manifest).
 *
 * It runs in the background inside the server process (one job at a time). The job uses a
 * snapshot of the starting user's ChurchTools cookies; nothing else of the user is kept.
 *
 * Its warnings and error are rendered in every language when they occur (see `JobText`); the API picks the
 * language of the user who asks.
 */

const DOWNLOAD_CONCURRENCY = 4;
const DOWNLOAD_TIMEOUT_MS = 60_000;
const MAX_WARNINGS = 300;
const MANIFEST_SAVE_EVERY = 50;
/** Pause before failed downloads are retried, and between the retries. */
const RETRY_PAUSE_MS = 5_000;
const RETRY_GAP_MS = 250;
/** Wait time when ChurchTools answers an API call with 429 (the client retries the call). */
const RATE_LIMIT_WAIT_MS = 30_000;

type StoredSyncJob = store.StoredSyncJob;

interface Runner {
  job: StoredSyncJob;
  cancelled: boolean;
  /** ChurchTools person id of the user who started the job. */
  userId: number;
}

const RUNNER_KEY = Symbol.for('event-song-downloader.songSync');

function slot(): { current: Runner | null } {
  const g = globalThis as unknown as Record<symbol, { current: Runner | null } | undefined>;
  return (g[RUNNER_KEY] ??= { current: null });
}

const copy = (job: StoredSyncJob): StoredSyncJob => ({ ...job, warnings: [...job.warnings] });

/** A server text in every language (kept in the job state, which outlives the request that started the job). */
function inAllLanguages(text: ServerText): store.JobText {
  if (typeof text === 'string') return text;
  return Object.fromEntries(LOCALES.map((locale) => [locale, text(messages[locale].server)])) as Record<Locale, string>;
}

const inLanguage = (text: store.JobText, locale: Locale): string => (typeof text === 'string' ? text : (text[locale] ?? text.en));

/** The job as the API answers it: its texts in the given language. */
function render(job: StoredSyncJob, locale: Locale): SyncJobState {
  return {
    ...job,
    warnings: job.warnings.map((w) => inLanguage(w, locale)),
    error: job.error === null ? null : inLanguage(job.error, locale),
  };
}

async function requestLocale(): Promise<Locale> {
  try {
    return (await getLocaleInfo()).locale;
  } catch {
    return DEFAULT_LOCALE; // outside of a request
  }
}

export function isSyncRunning(): boolean {
  return slot().current !== null;
}

/** Rejects store mutations while a synchronization is running (423 Locked). */
export function assertNoSyncRunning(): void {
  if (isSyncRunning()) throw new HttpError(423, (m) => m.syncRunning);
}

/** The running job, otherwise the last finished one (null = never synchronized), in the request's language. */
export async function getJobState(): Promise<SyncJobState | null> {
  const running = slot().current;
  const job = running ? running.job : await store.getLastJob();
  return job ? render(job, await requestLocale()) : null;
}

export function cancelSync(): boolean {
  const running = slot().current;
  if (!running) return false;
  running.cancelled = true;
  return true;
}

/** Starts a job in the background (`getJobState()` reports its progress). */
export function startSync(kind: SyncJobKind, jarSnapshot: string, user: SessionUser): void {
  assertNoSyncRunning();
  const job: StoredSyncJob = {
    id: randomUUID(),
    kind,
    status: 'running',
    phase: 'listing',
    startedAt: new Date().toISOString(),
    finishedAt: null,
    startedBy: `${user.firstName} ${user.lastName}`.trim() || `Person ${user.id}`,
    pagesDone: 0,
    pagesTotal: null,
    songs: 0,
    filesMatched: 0,
    toDownload: 0,
    processed: 0,
    added: 0,
    updated: 0,
    unchanged: 0,
    skippedLocalChanges: 0,
    failed: 0,
    warnings: [],
    warningCount: 0,
    error: null,
  };
  const runner: Runner = { job, cancelled: false, userId: user.id };
  slot().current = runner;
  void run(runner, jarSnapshot);
}

// --- job -----------------------------------------------------------------------------

const isUnauthorized = (err: unknown): boolean => (err instanceof HttpError ? err.status === 401 : getStatus(err) === 401);

function errorMessage(err: unknown): ServerText {
  if (isUnauthorized(err)) return (m) => m.sessionExpired;
  if (err instanceof HttpError) return err.text;
  if (getStatus(err) === 403) return (m) => m.noSongReadPermission;
  return getCtErrorMessage(err) ?? ((m) => m.syncUnexpectedError);
}

function warn(job: StoredSyncJob, text: ServerText): void {
  job.warningCount++;
  if (job.warnings.length < MAX_WARNINGS) job.warnings.push(inAllLanguages(text));
}

type WorkMode = 'add' | 'update' | 'verify';

interface WorkItem {
  localName: string;
  remote: RemoteFile;
  mode: WorkMode;
}

function manifestEntry(item: WorkItem, written: { size: number; mtimeMs: number; sha256: string }): store.ManifestEntry {
  const { remote } = item;
  return {
    name: item.localName,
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

/** True if ChurchTools has a different version than the one recorded in the manifest. */
export function remoteDiffers(entry: store.ManifestEntry | undefined, remote: RemoteFile): boolean {
  if (!entry) return true;
  if (entry.modifiedDate !== remote.modifiedDate) return true;
  return entry.fileId !== null && remote.fileId !== null && entry.fileId !== remote.fileId;
}

/** Picks the files to sync (configured extensions, first file per name wins) and warns about duplicates. */
function selectCandidates(job: StoredSyncJob, files: RemoteFile[], extensions: readonly string[]): { localName: string; remote: RemoteFile }[] {
  const matching = files.filter((f) => store.matchesExtension(f.name, extensions));
  job.filesMatched = matching.length;
  const firstByName = new Map<string, RemoteFile>();
  const candidates: { localName: string; remote: RemoteFile }[] = [];
  for (const remote of matching) {
    const localName = store.toLocalName(remote.name);
    if (!localName) {
      warn(job, (m) => m.warnInvalidFileName(remote.name, remote.songName));
      continue;
    }
    const key = localName.toLowerCase();
    const first = firstByName.get(key);
    if (first) {
      warn(job, (m) => m.warnDuplicateFileName(first, remote));
      continue;
    }
    firstByName.set(key, remote);
    candidates.push({ localName, remote });
  }
  return candidates;
}

async function planDownloads(job: StoredSyncJob, candidates: { localName: string; remote: RemoteFile }[]): Promise<WorkItem[]> {
  const manifest = await store.getManifestEntries();
  const work: WorkItem[] = [];
  for (const { localName, remote } of candidates) {
    const local = await store.statLocalFile(localName);
    const entry = manifest[localName];
    if (local && entry && !remoteDiffers(entry, remote)) {
      job.unchanged++; // like the C# tool: present and same modifiedDate => skip
      continue;
    }
    if (local && entry && !(await store.isUnchangedSinceSync(local, entry))) {
      job.skippedLocalChanges++;
      warn(job, (m) => m.warnChangedBothSides(localName));
      continue;
    }
    work.push({ localName, remote, mode: !local ? 'add' : entry ? 'update' : 'verify' });
  }
  return work;
}

async function downloadOne(runner: Runner, item: WorkItem, jar: ReturnType<typeof createChurchToolsClient>['jar']): Promise<void> {
  const { job } = runner;
  const { bytes } = await downloadChurchToolsFile(jar, resolveChurchToolsUrl(item.remote.fileUrl), {
    name: item.remote.name,
    timeoutMs: DOWNLOAD_TIMEOUT_MS,
  });
  if (item.mode === 'verify') {
    // a local file without manifest entry (e.g. copied into the folder): keep it unless it is identical
    const local = await store.statLocalFile(item.localName);
    const existing = await store.readSongFile(item.localName);
    if (local && store.sha256(existing) === store.sha256(bytes)) {
      await store.setManifestEntry(manifestEntry(item, { size: local.size, mtimeMs: local.mtimeMs, sha256: store.sha256(bytes) }));
      job.unchanged++;
    } else {
      job.skippedLocalChanges++;
      warn(job, (m) => m.warnLocalDiffers(item.localName));
    }
    return;
  }
  const written = await store.writeSongFile(item.localName, bytes);
  await store.setManifestEntry(manifestEntry(item, written));
  if (item.mode === 'add') job.added++;
  else job.updated++;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs the downloads with a small worker pool; a 401 stops all workers. Failed files (timeouts,
 * rate limiting, 5xx) are retried once at the end - after a pause, one by one - before they count as failed.
 */
async function downloadAll(runner: Runner, work: WorkItem[], jar: ReturnType<typeof createChurchToolsClient>['jar']): Promise<void> {
  const { job } = runner;
  let fatal: unknown = null;
  let sinceSave = 0;
  const retries: WorkItem[] = [];

  async function attempt(item: WorkItem, final: boolean): Promise<void> {
    try {
      await downloadOne(runner, item, jar);
      job.processed++;
      if (++sinceSave >= MANIFEST_SAVE_EVERY) {
        sinceSave = 0;
        await store.saveManifest();
      }
    } catch (err) {
      if (isUnauthorized(err)) {
        fatal = err;
        return;
      }
      if (!final && !(err instanceof HttpError && err.status < 500)) {
        retries.push(item); // 502 from the download helper also covers timeouts and 429/5xx answers
        return;
      }
      job.processed++;
      job.failed++;
      // HttpErrors of the download helper already name the file
      const reason = errorMessage(err);
      warn(job, err instanceof HttpError ? err.text : (m) => m.fileNotSaved(item.localName, renderText(reason, m)));
      if (!(err instanceof HttpError)) console.error(`[sync] ${item.localName}: ${describeError(err)}`);
    }
  }

  let next = 0;
  async function worker(): Promise<void> {
    while (!fatal && !runner.cancelled && next < work.length) await attempt(work[next++], false);
  }
  await Promise.all(Array.from({ length: Math.min(DOWNLOAD_CONCURRENCY, work.length) }, worker));

  if (retries.length && !fatal && !runner.cancelled) {
    job.phase = 'retrying';
    await sleep(RETRY_PAUSE_MS);
  }
  for (const item of retries) {
    if (fatal || runner.cancelled) break;
    await attempt(item, true);
    await sleep(RETRY_GAP_MS);
  }
  if (fatal) throw fatal;
}

async function run(runner: Runner, jarSnapshot: string): Promise<void> {
  const { job } = runner;
  try {
    await store.ensureStore();
    const { client, jar } = createChurchToolsClient(jarSnapshot);
    client.setRateLimitTimeout(RATE_LIMIT_WAIT_MS); // many requests in a row: wait on 429 instead of failing
    client.setRateLimitInterceptor();

    const { files, songs } = await fetchAllSongFiles(
      client,
      (progress) => {
        job.pagesDone = progress.pagesDone;
        job.pagesTotal = progress.pagesTotal;
        job.songs = progress.songs;
      },
      () => runner.cancelled,
    );
    job.songs = songs;
    if (runner.cancelled) return await finish(runner, 'cancelled');
    await store.saveCatalog(files, new Date().toISOString());

    const settings = await store.getSettings();
    const candidates = selectCandidates(job, files, settings.extensions);
    if (job.kind === 'catalog') return await finish(runner, 'success');

    job.phase = 'comparing';
    const work = await planDownloads(job, candidates);
    job.toDownload = work.length;

    job.phase = 'downloading';
    await downloadAll(runner, work, jar);

    job.phase = 'saving';
    await store.saveManifest();
    await finish(runner, runner.cancelled ? 'cancelled' : 'success');
  } catch (err) {
    if (!isUnauthorized(err) && !(err instanceof HttpError)) console.error(`[sync] failed: ${describeError(err)}`);
    job.error = inAllLanguages(errorMessage(err));
    if (isUnauthorized(err)) forgetSongAccess(runner.userId); // the next request re-checks the login
    await store.saveManifest().catch(() => undefined); // keep what was downloaded so far
    await finish(runner, 'error');
  }
}

async function finish(runner: Runner, status: StoredSyncJob['status']): Promise<void> {
  const { job } = runner;
  job.status = status;
  job.finishedAt = new Date().toISOString();
  console.log(
    `[sync] ${job.kind} ${status}: ${job.songs} songs, ${job.filesMatched} files, +${job.added} ~${job.updated} =${job.unchanged} ` +
      `skipped ${job.skippedLocalChanges}, failed ${job.failed}, ${job.warningCount} warnings`,
  );
  try {
    await store.saveLastJob(copy(job));
  } catch (err) {
    console.error(`[sync] cannot save job result: ${describeError(err)}`);
  } finally {
    if (slot().current === runner) slot().current = null;
  }
}
