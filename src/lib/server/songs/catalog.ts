import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import type { AxiosResponse } from 'axios';
import type { ArrangementDetails } from '@/lib/chordProTypes';
import { HttpError } from '../http';
import type { RemoteFile } from './store';

/** Reading songs and their arrangement files from ChurchTools (`/api/songs`). */

const SONGS_PAGE_SIZE = 100;
const SONGS_MAX_PAGES = 1000;

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const asArray = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObject) : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const posInt = (v: unknown): number | null => {
  const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : null;
};

/** Unlike other ids, a category id may be 0: it must not get lost, the edit right is checked against it. */
export const categoryIdOf = (v: unknown): number | null => (v === 0 || v === '0' ? 0 : posInt(v));

/** Key, tempo and time of a raw arrangement. */
export function toArrangementDetails(raw: Raw): ArrangementDetails {
  // `tempo` is the current field, `bpm` its older (string) alias
  const bpm = Number(String(raw.tempo ?? raw.bpm ?? '').replace(',', '.'));
  return {
    key: str(raw.keyOfArrangement ?? raw.key).trim() || null,
    bpm: Number.isFinite(bpm) && bpm > 0 && bpm < 400 ? bpm : null,
    beat: str(raw.beat).replace(/\s/g, '') || null,
  };
}

/** The file id: top-level `id`, otherwise the `id` query parameter of the download URL. */
function fileIdOf(file: Raw, fileUrl: string): number | null {
  const direct = posInt(file.id);
  if (direct) return direct;
  try {
    return posInt(new URL(fileUrl, 'http://placeholder').searchParams.get('id') ?? undefined);
  } catch {
    return null;
  }
}

/** All arrangement files of one raw ChurchTools song. */
export function toRemoteFiles(rawSong: unknown): RemoteFile[] {
  if (!isObject(rawSong)) return [];
  const songId = posInt(rawSong.id);
  if (!songId) return [];
  const songName = str(rawSong.name);
  const category = isObject(rawSong.category) ? str(rawSong.category.name) || null : null;
  const categoryId = isObject(rawSong.category) ? categoryIdOf(rawSong.category.id) : null;
  const files: RemoteFile[] = [];
  for (const arrangement of asArray(rawSong.arrangements)) {
    const arrangementId = posInt(arrangement.id);
    if (!arrangementId) continue;
    for (const file of asArray(arrangement.files)) {
      const name = str(file.name).trim();
      const fileUrl = str(file.fileUrl);
      if (!name || !fileUrl) continue;
      const meta = isObject(file.meta) ? file.meta : {};
      files.push({
        name,
        fileId: fileIdOf(file, fileUrl),
        fileUrl,
        modifiedDate: str(meta.modifiedDate) || str(meta.createdDate) || null,
        size: posInt(file.size) ?? posInt(meta.size) ?? null,
        songId,
        songName,
        arrangementId,
        arrangementName: str(arrangement.name),
        category,
        categoryId,
      });
    }
  }
  return files;
}

interface SongsPage {
  data?: unknown;
  meta?: { count?: number; pagination?: { total?: number; lastPage?: number } };
}

export interface ListingProgress {
  pagesDone: number;
  pagesTotal: number | null;
  songs: number;
}

/**
 * Pages through `GET /api/songs?limit=100&page=N` (all songs, like the C# `TaskGetAllFiles`)
 * and returns the files of all arrangements.
 */
export async function fetchAllSongFiles(
  client: ChurchToolsClient,
  onProgress: (progress: ListingProgress) => void,
  isCancelled: () => boolean,
): Promise<{ files: RemoteFile[]; songs: number }> {
  const files: RemoteFile[] = [];
  let songs = 0;
  for (let page = 1; page <= SONGS_MAX_PAGES; page++) {
    if (isCancelled()) break;
    const response = await client.get<AxiosResponse<SongsPage>>('/songs', { page, limit: SONGS_PAGE_SIZE }, { rawResponse: true });
    const body = response.data;
    const items = Array.isArray(body?.data) ? body.data : [];
    songs += items.length;
    for (const song of items) files.push(...toRemoteFiles(song));

    const lastPage = body?.meta?.pagination?.lastPage;
    const total = body?.meta?.pagination?.total ?? body?.meta?.count;
    const pagesTotal = typeof lastPage === 'number' ? lastPage : typeof total === 'number' ? Math.ceil(total / SONGS_PAGE_SIZE) : null;
    onProgress({ pagesDone: page, pagesTotal, songs });

    if (lastPage !== undefined && lastPage <= page) break;
    if (typeof total === 'number' && songs >= total) break;
    if (items.length < SONGS_PAGE_SIZE) break;
  }
  return { files, songs };
}

/** One song as it is now (`GET /api/songs/{id}`): its files, and the details of its arrangements by id. */
export async function fetchSong(client: ChurchToolsClient, songId: number): Promise<{ files: RemoteFile[]; details: Map<number, ArrangementDetails> }> {
  const song = await client.get<unknown>(`/songs/${songId}`);
  if (!isObject(song)) throw new HttpError(502, (m) => m.invalidSong);
  const details = new Map(asArray(song.arrangements).map((a) => [posInt(a.id) ?? 0, toArrangementDetails(a)]));
  return { files: toRemoteFiles(song), details };
}

/** Fresh files of one song. */
export async function fetchSongFiles(client: ChurchToolsClient, songId: number): Promise<RemoteFile[]> {
  return (await fetchSong(client, songId)).files;
}
