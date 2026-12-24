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
export type { Catalog, JobText, LocalFile, ManifestEntry, RemoteFile, StoredSyncJob, WrittenFile } from './types';
export { ensureStore, storeDir, storeVersion, withStoreLock } from './state';
export {
  getCatalog,
  getLastJob,
  getManifestEntries,
  saveCatalog,
  saveLastJob,
  saveManifest,
  setManifestEntry,
  updateCatalogSong,
} from './metadata';
export { getSettings, matchesExtension, normalizeExtensions, saveSettings } from './settings';
export { parseLocalName, toLocalName } from './fileNames';
export {
  isUnchangedSinceSync, listLocalFiles, readSongFile, sha256, statLocalFile, storeStats, writeSongFile,
} from './localFiles';
