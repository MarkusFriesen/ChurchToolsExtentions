import type { ManifestEntry, RemoteFile, WrittenFile } from './store';

/** What the manifest records about a local file: where it comes from in ChurchTools, and what was written. */
export function toManifestEntry(name: string, remote: RemoteFile, written: WrittenFile): ManifestEntry {
  return {
    name,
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
export function remoteDiffers(entry: ManifestEntry | undefined, remote: RemoteFile): boolean {
  if (!entry) return true;
  if (entry.modifiedDate !== remote.modifiedDate) return true;
  return entry.fileId !== null && remote.fileId !== null && entry.fileId !== remote.fileId;
}
