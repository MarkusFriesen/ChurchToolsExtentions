import type { CookieJar } from 'tough-cookie';
import { describeError } from '../../churchtools';
import { downloadChurchToolsFile, resolveChurchToolsUrl } from '../../download';
import { HttpError, renderText } from '../../http';
import { toManifestEntry } from '../manifestEntry';
import * as store from '../store';
import type { WorkItem } from './plan';
import { errorMessage, isUnauthorized, warn } from './report';
import type { Runner } from './state';

/** Downloads the files of a job into the store. */

const DOWNLOAD_CONCURRENCY = 4;
const DOWNLOAD_TIMEOUT_MS = 60_000;
const MANIFEST_SAVE_EVERY = 50;
/** Pause before failed downloads are retried, and between the retries. */
const RETRY_PAUSE_MS = 5_000;
const RETRY_GAP_MS = 250;

async function downloadOne(runner: Runner, item: WorkItem, jar: CookieJar): Promise<void> {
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
      await store.setManifestEntry(
        toManifestEntry(item.localName, item.remote, {
          size: local.size,
          mtimeMs: local.mtimeMs,
          sha256: store.sha256(bytes),
        }),
      );
      job.unchanged++;
    } else {
      job.skippedLocalChanges++;
      warn(job, (m) => m.warnLocalDiffers(item.localName));
    }
    return;
  }
  const written = await store.writeSongFile(item.localName, bytes);
  await store.setManifestEntry(toManifestEntry(item.localName, item.remote, written));
  if (item.mode === 'add') job.added++;
  else job.updated++;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs the downloads with a small worker pool; a 401 stops all workers. Failed files (timeouts,
 * rate limiting, 5xx) are retried once at the end - after a pause, one by one - before they count as failed.
 */
export async function downloadAll(runner: Runner, work: WorkItem[], jar: CookieJar): Promise<void> {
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
