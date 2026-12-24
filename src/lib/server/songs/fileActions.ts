import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import type { CookieJar } from 'tough-cookie';
import type { SongFileRow, UploadResult } from '@/lib/syncTypes';
import { getStatus } from '../churchtools';
import { downloadChurchToolsFile, resolveChurchToolsUrl } from '../download';
import { HttpError } from '../http';
import { canEditCategory, canUploadToStore, canViewCategory, type SongPermissions } from './access';
import { arrangementFiles, replaceArrangementFile } from './arrangementFiles';
import { fetchSongFiles } from './catalog';
import { getRow } from './fileView';
import { toManifestEntry } from './manifestEntry';
import { fileCategory, findRemote, sameName, storedCategory } from './remoteFiles';
import * as store from './store';
import type { RemoteFile } from './store';
import { assertNoSyncRunning } from './sync';

/** What a user can do with one file: download, load from ChurchTools, upload to ChurchTools or into the store. */

const DOWNLOAD_TIMEOUT_MS = 60_000;

const noViewRight = () => new HttpError(403, (m) => m.noCategoryViewRight);
const noEditRight = () => new HttpError(403, (m) => m.noCategoryEditRight);

/** Reading the stored content: needs the view right for the category it came from. */
export async function assertCanDownload(name: string, permissions: SongPermissions): Promise<void> {
  if (!canViewCategory(permissions, await storedCategory(name))) throw noViewRight();
}

/** Reloads the song from ChurchTools and returns the arrangement file matching `name`. */
async function refreshSong(
  client: ChurchToolsClient,
  songId: number,
  arrangementId: number,
  name: string,
): Promise<{ fresh: RemoteFile[]; match?: RemoteFile }> {
  let fresh: RemoteFile[];
  try {
    fresh = await fetchSongFiles(client, songId);
  } catch (err) {
    if (getStatus(err) === 404) {
      await store.updateCatalogSong(songId, []);
      throw new HttpError(404, (m) => m.songGone);
    }
    throw err;
  }
  await store.updateCatalogSong(songId, fresh);
  const sameFile = (f: RemoteFile) => sameName(store.toLocalName(f.name) ?? '', name);
  const match = fresh.find((f) => f.arrangementId === arrangementId && sameFile(f)) ?? fresh.find(sameFile);
  return { fresh, match };
}

/** Downloads one file from ChurchTools into the store (overwrites local changes). */
export async function pullFile(
  client: ChurchToolsClient,
  jar: CookieJar,
  name: string,
  permissions: SongPermissions,
): Promise<SongFileRow | null> {
  assertNoSyncRunning();
  const known = await findRemote(name);
  if (!known) throw new HttpError(404, (m) => m.fileNotInList(name));
  if (!canViewCategory(permissions, known.categoryId)) throw noViewRight();
  const { match } = await refreshSong(client, known.songId, known.arrangementId, name);
  if (!match) throw new HttpError(404, (m) => m.fileGoneInChurchTools(name));

  const { bytes } = await downloadChurchToolsFile(jar, resolveChurchToolsUrl(match.fileUrl), {
    name: match.name,
    timeoutMs: DOWNLOAD_TIMEOUT_MS,
  });
  await store.withStoreLock(async () => {
    const written = await store.writeSongFile(name, bytes);
    await store.setManifestEntry(toManifestEntry(name, match, written));
    await store.saveManifest();
  });
  return getRow(name, permissions);
}

/** Uploads the local file to its ChurchTools arrangement, replacing the version there. */
export async function pushFile(
  client: ChurchToolsClient,
  name: string,
  permissions: SongPermissions,
): Promise<SongFileRow | null> {
  assertNoSyncRunning();
  const local = await store.statLocalFile(name);
  if (!local) throw new HttpError(404, (m) => m.fileNotInStore(name));
  const entry = (await store.getManifestEntries())[name];
  const remote = await findRemote(name);
  if (!remote && !entry) throw new HttpError(400, (m) => m.noArrangementKnown(name));
  const remoteName = remote ? remote.name : entry.remoteName;
  const { songId, arrangementId } = remote ?? entry;
  if (!canEditCategory(permissions, (remote ?? entry).categoryId)) throw noEditRight();
  await assertCanDownload(name, permissions); // the content becomes readable in the target song

  const previous = (await arrangementFiles(client, arrangementId)).filter((f) => sameName(store.toLocalName(f.name) ?? '', name));
  const bytes = await store.readSongFile(name);

  const { newIds, deleteFailed } = await replaceArrangementFile(
    client,
    arrangementId,
    remoteName,
    bytes,
    previous.map((f) => f.id),
  );

  const { fresh } = await refreshSong(client, songId, arrangementId, name);
  const sameFile = (f: RemoteFile) => f.arrangementId === arrangementId && sameName(store.toLocalName(f.name) ?? '', name);
  const uploaded = fresh.find((f) => sameFile(f) && f.fileId !== null && newIds.has(f.fileId)) ?? fresh.find(sameFile);
  if (uploaded) {
    await store.withStoreLock(async () => {
      await store.setManifestEntry(
        toManifestEntry(name, uploaded, { size: local.size, mtimeMs: local.mtimeMs, sha256: store.sha256(bytes) }),
      );
      await store.saveManifest();
    });
  }
  if (deleteFailed) {
    throw new HttpError(502, (m) => m.oldVersionNotDeleted);
  }
  if (!uploaded) throw new HttpError(502, (m) => m.uploadedNotFound);
  return getRow(name, permissions);
}

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/** Saves a file uploaded from the browser into the store. */
export async function uploadToStore(
  rawName: string,
  bytes: Uint8Array,
  overwrite: boolean,
  permissions: SongPermissions,
): Promise<UploadResult> {
  assertNoSyncRunning();
  if (!canUploadToStore(permissions)) throw new HttpError(403, (m) => m.uploadRequiresEditRight);
  const name = store.toLocalName(rawName.split(/[\\/]/).pop() ?? ''); // some browsers send a path
  if (!name) throw new HttpError(400, (m) => m.invalidFileName);
  // replacing the file of a known song needs the edit right for that song's category
  const category = await fileCategory(name);
  if (category !== null && !canEditCategory(permissions, category)) throw noEditRight();
  const { extensions } = await store.getSettings();
  if (!store.matchesExtension(name, extensions)) {
    throw new HttpError(400, (m) => m.onlyExtensionsAllowed(extensions.join(', ')));
  }
  if (bytes.byteLength === 0) throw new HttpError(400, (m) => m.fileEmpty);
  return store.withStoreLock(async () => {
    // keep the spelling of an existing file that differs only in case
    const existing = (await store.listLocalFiles(extensions)).find((f) => sameName(f.name, name));
    if (existing && !overwrite) throw new HttpError(409, (m) => m.fileAlreadyInStore(existing.name));
    const target = existing?.name ?? name;
    await store.writeSongFile(target, bytes);
    return { name: target, replaced: !!existing };
  });
}
