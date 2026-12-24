import type { Locale } from '@/i18n/config';
import type { SyncJobState, SyncSettings } from '@/lib/syncTypes';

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

export interface Manifest {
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

/**
 * A text of a synchronization job, rendered in every language when it is produced (the job runs without a request),
 * so each user later sees it in their own language. A plain string is the same in all languages (texts from
 * ChurchTools, results saved before the app was translated).
 */
export type JobText = string | Record<Locale, string>;

/** A synchronization job as kept in memory and in `last-job.json`; the API answers it as a `SyncJobState`. */
export type StoredSyncJob = Omit<SyncJobState, 'warnings' | 'error'> & { warnings: JobText[]; error: JobText | null };

export interface StoreState {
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

/** What the manifest records about a file the app has written. */
export type WrittenFile = Pick<ManifestEntry, 'size' | 'mtimeMs' | 'sha256'>;
