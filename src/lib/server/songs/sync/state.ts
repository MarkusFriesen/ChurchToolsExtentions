import type { SyncJobState } from '@/lib/syncTypes';
import { DEFAULT_LOCALE, type Locale } from '@/i18n/config';
import { getLocaleInfo } from '@/i18n/server';
import { HttpError } from '../../http';
import * as store from '../store';
import type { JobText, StoredSyncJob } from '../store';

/** The synchronization job of this process: at most one runs at a time; its state is what the API reports. */

export interface Runner {
  job: StoredSyncJob;
  cancelled: boolean;
  /** ChurchTools person id of the user who started the job. */
  userId: number;
}

const RUNNER_KEY = Symbol.for('event-song-downloader.songSync');

export function slot(): { current: Runner | null } {
  const g = globalThis as unknown as Record<symbol, { current: Runner | null } | undefined>;
  return (g[RUNNER_KEY] ??= { current: null });
}

const inLanguage = (text: JobText, locale: Locale): string => (typeof text === 'string' ? text : (text[locale] ?? text.en));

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
