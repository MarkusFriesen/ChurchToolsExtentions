import { randomUUID } from 'node:crypto';
import type { SessionUser } from '@/lib/types';
import type { SyncJobKind } from '@/lib/syncTypes';
import { createChurchToolsClient } from '../../churchtools';
import { describeError } from '../../errors';
import { HttpError } from '../../http';
import { forgetSongAccess } from '../access';
import { fetchAllSongFiles } from '../catalog';
import * as store from '../store';
import type { StoredSyncJob } from '../store';
import { downloadAll } from './download';
import { planDownloads, selectCandidates } from './plan';
import { errorMessage, inAllLanguages, isUnauthorized } from './report';
import { assertNoSyncRunning, slot, type Runner } from './state';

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
/** Wait time when ChurchTools answers an API call with 429 (the client retries the call). */
const RATE_LIMIT_WAIT_MS = 30_000;

const copy = (job: StoredSyncJob): StoredSyncJob => ({ ...job, warnings: [...job.warnings] });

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
