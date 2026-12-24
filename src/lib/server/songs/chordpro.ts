import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import type { CookieJar } from 'tough-cookie';
import type { ArrangementDetails, ChordProFile, ChordProList, ChordProRef, ChordProSaveRequest } from '@/lib/chordProTypes';
import { describeError, getStatus } from '../churchtools';
import { downloadChurchToolsFile, resolveChurchToolsUrl } from '../download';
import { HttpError } from '../http';
import { canEditCategory, type SongPermissions } from './access';
import { fetchSong, fetchSongFiles } from './catalog';
import { arrangementFiles, replaceArrangementFile } from './arrangementFiles';
import * as store from './store';
import type { RemoteFile } from './store';

/**
 * ChordPro files in ChurchTools: reading them (Live section) and the chord sheet editor. The editor works on
 * ChurchTools directly, not on the song store: it opens the current file and a save replaces it there.
 */

/** File endings of ChordPro files. */
const CHORDPRO_EXTENSIONS = ['.cho', '.chordpro', '.chopro', '.crd'];
export const isChordPro = (name: string): boolean =>
  CHORDPRO_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext));

/** A ChordPro file is plain text: a few hundred KB is far more than any song needs. */
export const MAX_CHORDPRO_BYTES = 512 * 1024;
export const CHORDPRO_TIMEOUT_MS = 15_000;
/** Files the editor's list shows at once; the search narrows it down. */
const LIST_LIMIT = 100;

const BOM = '\ufeff';

export function decodeText(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  return text.startsWith(BOM) ? text.slice(1) : text;
}

const toUnixLines = (text: string): string => text.replace(/\r\n?/g, '\n');

/** The text as UTF-8, with the byte order mark and line ends of the file it replaces. */
function encodeLike(original: Uint8Array, text: string): Uint8Array {
  const hasBom = original[0] === 0xef && original[1] === 0xbb && original[2] === 0xbf;
  const hasCrLf = decodeText(original).includes('\r\n');
  const lines = toUnixLines(text);
  return new TextEncoder().encode((hasBom ? BOM : '') + (hasCrLf ? lines.replace(/\n/g, '\r\n') : lines));
}

// --- requests ------------------------------------------------------------------------

function parseId(raw: unknown): number {
  const id = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : raw;
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) throw new HttpError(400, 'Invalid id');
  return id;
}

export function parseChordProRef(raw: { songId: unknown; arrangementId: unknown; name: unknown }): ChordProRef {
  const { name } = raw;
  if (typeof name !== 'string' || name.length > 400 || !isChordPro(name)) throw new HttpError(400, (m) => m.invalidFileName);
  return { songId: parseId(raw.songId), arrangementId: parseId(raw.arrangementId), name };
}

export function parseChordProSave(body: Record<string, unknown>): ChordProSaveRequest {
  const ref = parseChordProRef({ songId: body.songId, arrangementId: body.arrangementId, name: body.name });
  const { text, version, overwrite } = body;
  if (typeof text !== 'string' || typeof version !== 'string') throw new HttpError(400, 'Invalid text or version');
  if (!text.trim()) throw new HttpError(400, (m) => m.fileEmpty);
  return { ...ref, text, version, overwrite: overwrite === true };
}

// --- list ----------------------------------------------------------------------------

const collator = new Intl.Collator('de', { sensitivity: 'base', numeric: true });

/** The ChordPro files the user may edit, from the last ChurchTools listing (the same one the synchronization uses). */
export async function listChordProFiles(q: string, permissions: SongPermissions): Promise<ChordProList> {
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

export async function loadChordProFile(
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
 * `oldVersionLeft`: the new file is there, but the previous one could not be deleted.
 */
export async function saveChordProFile(
  client: ChurchToolsClient,
  jar: CookieJar,
  req: ChordProSaveRequest,
  permissions: SongPermissions,
): Promise<{ version: string; oldVersionLeft: boolean }> {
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
  return { version: store.sha256(bytes), oldVersionLeft: deleteFailed };
}
