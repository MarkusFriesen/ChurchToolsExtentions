/** Types of the song synchronization (server-side song store), shared by client and server. */

/**
 * Status of one song file, comparing the local store with the last known ChurchTools listing:
 * - `in-sync`: local file is unchanged since the download and ChurchTools has not changed it since
 * - `remote-newer`: ChurchTools has a newer version (`meta.modifiedDate` changed)
 * - `local-changed`: the local file differs from what was downloaded (or was uploaded into the store)
 * - `conflict`: both changed
 * - `local-only`: only in the store (not / no longer in ChurchTools)
 * - `remote-only`: only in ChurchTools (not downloaded yet)
 */
export type FileStatus = 'in-sync' | 'remote-newer' | 'local-changed' | 'conflict' | 'local-only' | 'remote-only';

export const FILE_STATUSES: readonly FileStatus[] = ['in-sync', 'remote-newer', 'local-changed', 'conflict', 'local-only', 'remote-only'];

export interface SongFileRow {
  /** File name in the store (equals the ChurchTools file name unless that contained invalid characters). */
  name: string;
  status: FileStatus;
  songId: number | null;
  songName: string | null;
  arrangementId: number | null;
  arrangementName: string | null;
  category: string | null;
  local: { size: number; modifiedAt: string } | null;
  remote: { fileId: number | null; size: number | null; modifiedDate: string | null } | null;
  /** Number of ChurchTools files that map to this name (> 1 = duplicate file name). */
  remoteCount: number;
  /** The local file can be uploaded to ChurchTools (the arrangement is known). */
  canPush: boolean;
}

export type StatusCounts = Record<FileStatus | 'all', number>;

export interface SongFilesPage {
  /** Number of rows matching search and status filter. */
  total: number;
  offset: number;
  items: SongFileRow[];
  /** Counts per status for the current search (ignoring the status filter). */
  counts: StatusCounts;
  /** When the ChurchTools listing was last loaded, null = never. */
  catalogFetchedAt: string | null;
}

export interface SyncSettings {
  /** Lower-case file extensions incl. dot, e.g. `.sng`. */
  extensions: string[];
}

export type SyncJobKind = 'sync' | 'catalog';
export type SyncJobStatus = 'running' | 'success' | 'error' | 'cancelled';
export type SyncPhase = 'listing' | 'comparing' | 'downloading' | 'retrying' | 'saving';

export interface SyncJobState {
  id: string;
  /** `sync` = list + download, `catalog` = only refresh the ChurchTools listing. */
  kind: SyncJobKind;
  status: SyncJobStatus;
  phase: SyncPhase;
  startedAt: string;
  finishedAt: string | null;
  /** Display name of the user who started the job. */
  startedBy: string;
  pagesDone: number;
  pagesTotal: number | null;
  songs: number;
  /** ChurchTools files with a configured extension. */
  filesMatched: number;
  /** Files that have to be downloaded (new or changed in ChurchTools). */
  toDownload: number;
  /** Files processed in the download phase (downloaded, skipped or failed). */
  processed: number;
  added: number;
  updated: number;
  unchanged: number;
  /** Not overwritten because the local file was changed. */
  skippedLocalChanges: number;
  failed: number;
  /** First warnings (capped); `warningCount` is the total. */
  warnings: string[];
  warningCount: number;
  error: string | null;
}

export interface SyncOverview {
  store: { dir: string; fileCount: number; totalBytes: number };
  settings: SyncSettings;
  catalog: { fetchedAt: string | null; fileCount: number };
  /** The running job, or the last finished one (null = never synchronized). */
  job: SyncJobState | null;
}

export interface UploadResult {
  name: string;
  /** True if an existing file was replaced. */
  replaced: boolean;
}
