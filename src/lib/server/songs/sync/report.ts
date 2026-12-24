import { LOCALES, type Locale } from '@/i18n/config';
import { messages } from '@/i18n/messages';
import { getCtErrorMessage, getStatus } from '../../churchtools';
import { HttpError, type ServerText } from '../../http';
import type { JobText, StoredSyncJob } from '../store';

/** Warnings and errors of a job, rendered in every language when they occur (see `JobText`). */

const MAX_WARNINGS = 300;

/** A server text in every language (kept in the job state, which outlives the request that started the job). */
export function inAllLanguages(text: ServerText): JobText {
  if (typeof text === 'string') return text;
  return Object.fromEntries(LOCALES.map((locale) => [locale, text(messages[locale].server)])) as Record<Locale, string>;
}

export const isUnauthorized = (err: unknown): boolean =>
  err instanceof HttpError ? err.status === 401 : getStatus(err) === 401;

export function errorMessage(err: unknown): ServerText {
  if (isUnauthorized(err)) return (m) => m.sessionExpired;
  if (err instanceof HttpError) return err.text;
  if (getStatus(err) === 403) return (m) => m.noSongReadPermission;
  return getCtErrorMessage(err) ?? ((m) => m.syncUnexpectedError);
}

export function warn(job: StoredSyncJob, text: ServerText): void {
  job.warningCount++;
  if (job.warnings.length < MAX_WARNINGS) job.warnings.push(inAllLanguages(text));
}
