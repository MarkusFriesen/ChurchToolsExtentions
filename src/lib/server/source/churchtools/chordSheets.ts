import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import type { CookieJar } from 'tough-cookie';
import type { ArrangementDetails, ChordProFile, ChordProList, ChordProRef, ChordProSaveRequest } from '@/lib/chordProTypes';
import { downloadChurchToolsFile, resolveChurchToolsUrl } from '../../download';
import { describeError, getStatus } from '../../errors';
import { HttpError } from '../../http';
import { arrangementFiles, replaceArrangementFile } from '../../songs/arrangementFiles';
import { fetchSong, fetchSongFiles } from '../../songs/catalog';
import {
  CHORDPRO_TIMEOUT_MS,
  decodeText,
  encodeLike,
  isChordPro,
  MAX_CHORDPRO_BYTES,
  toUnixLines,
} from '../../songs/chordpro';
import { canEditCategory, type SongPermissions } from '../../songs/permissions';
import * as store from '../../songs/store';
import type { RemoteFile } from '../../songs/store';
import type { SavedChordSheet } from '../types';

/**
 * The chord sheet editor's files in ChurchTools. It works on ChurchTools directly, not on the song store: it opens the
 * current file and a save replaces it there.
 */

/** Files the editor's list shows at once; the search narrows it down. */
const LIST_LIMIT = 100;

// --- list ----------------------------------------------------------------------------

const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true });

/** The ChordPro files the user may edit, from the last ChurchTools listing (the same one the synchronization uses). */
export async function listChordSheets(q: string, permissions: SongPermissions): Promise<ChordProList> {
  const catalog = await store.getCatalog();
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = catalog.files.filter((f) => {
    if (!isChordPro(f.name) || !canEditCategory(permissions, f.categoryId)) return false;
    const haystack = `${f.songName} ${f.arrangementName} ${f.name}`.toLowerCase();
    return terms.every((t) => haystack.includes(t));
  });
  matches.sort(
    (a, b) => collator.compare(a.songName, b.songName) || collator.compare(a.arrangementName, b.arrangementName),
  );
  return {
    items: matches
      .slice(0, LIST_LIMIT)
      .map(({ songId, songName, arrangementId, arrangementName, name }) => ({
        songId,
        songName,
        arrangementId,
        arrangementName,
        name,
      })),
    total: matches.length,
    fetchedAt: catalog.fetchedAt,
  };
}

// --- open and save -------------------------------------------------------------------

/** The file as it is in ChurchTools now; 403 unless the user may edit the song's category. */
async function openCurrent(
  client: ChurchToolsClient,
  jar: CookieJar,
  ref: ChordProRef,
  permissions: SongPermissions,
): Promise<{ file: RemoteFile; details: ArrangementDetails; bytes: Uint8Array }> {
  let song: Awaited<ReturnType<typeof fetchSong>>;
  try {
    song = await fetchSong(client, ref.songId);
  } catch (err) {
    if (getStatus(err) === 404) throw new HttpError(404, (m) => m.songGone);
    throw err;
  }
  const file = song.files.find((f) => f.arrangementId === ref.arrangementId && f.name === ref.name.trim());
  if (!file) throw new HttpError(404, (m) => m.fileGoneInChurchTools(ref.name));
  if (!canEditCategory(permissions, file.categoryId)) throw new HttpError(403, (m) => m.noCategoryEditRight);
  const { bytes } = await downloadChurchToolsFile(jar, resolveChurchToolsUrl(file.fileUrl), {
    name: file.name,
    maxBytes: MAX_CHORDPRO_BYTES,
    timeoutMs: CHORDPRO_TIMEOUT_MS,
  });
  return { file, details: song.details.get(file.arrangementId) ?? { key: null, bpm: null, beat: null }, bytes };
}

export async function openChordSheet(
  client: ChurchToolsClient,
  jar: CookieJar,
  ref: ChordProRef,
  permissions: SongPermissions,
): Promise<ChordProFile> {
  const { file, details, bytes } = await openCurrent(client, jar, ref, permissions);
  return {
    songId: file.songId,
    songName: file.songName,
    arrangementId: file.arrangementId,
    arrangementName: file.arrangementName,
    name: file.name,
    text: toUnixLines(decodeText(bytes)),
    details,
    version: store.sha256(bytes),
  };
}

/** The ids of the version being replaced: only that file, even if the arrangement has others with the same name. */
async function idsToReplace(client: ChurchToolsClient, file: RemoteFile): Promise<number[]> {
  const sameName = (await arrangementFiles(client, file.arrangementId))
    .filter((f) => f.name.trim() === file.name)
    .map((f) => f.id);
  return file.fileId !== null && sameName.includes(file.fileId) ? [file.fileId] : sameName;
}

/**
 * Replaces the file in ChurchTools with the edited text. 409 if it was changed there since it was opened.
 * It warns if the new file is there, but the previous one could not be deleted.
 */
export async function saveChordSheet(
  client: ChurchToolsClient,
  jar: CookieJar,
  req: ChordProSaveRequest,
  permissions: SongPermissions,
): Promise<SavedChordSheet> {
  const { file, bytes: current } = await openCurrent(client, jar, req, permissions);
  if (!req.overwrite && store.sha256(current) !== req.version)
    throw new HttpError(409, (m) => m.fileChangedMeanwhile(file.name));

  const bytes = encodeLike(current, req.text);
  if (bytes.byteLength > MAX_CHORDPRO_BYTES)
    throw new HttpError(413, (m) => m.uploadTooLarge(MAX_CHORDPRO_BYTES / (1024 * 1024)));
  const { deleteFailed } = await replaceArrangementFile(
    client,
    file.arrangementId,
    file.name,
    bytes,
    await idsToReplace(client, file),
  );

  // the file is saved: a failure to refresh the listing is not a failure of the save
  try {
    await store.updateCatalogSong(file.songId, await fetchSongFiles(client, file.songId));
  } catch (err) {
    console.error(`[chordpro] could not refresh the song after saving: ${describeError(err)}`);
  }
  return { version: store.sha256(bytes), warning: deleteFailed ? (m) => m.oldVersionNotDeleted : null };
}
