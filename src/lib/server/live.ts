// Reads what the Live section needs from ChurchTools: events with songs, and an event's songs with their
// ChordPro text. The ChordPro files are read here (from the cache, or with the user's session) so the device gets the
// whole setlist in one response and can keep it for offline use.

import type { ArrangementDetails } from '@/lib/chordProTypes';
import type { LiveChordPro, LiveChordProStatus, LiveEvent, LiveSong } from '@/lib/liveTypes';
import type { ChurchToolsContext } from './auth';
import { describeError, getStatus } from './churchtools';
import { isRateLimited, type Cached } from './ctCache';
import { downloadChurchToolsFile, resolveChurchToolsUrl } from './download';
import { HttpError } from './http';
import { audienceKey, fileVersion, readAgenda, readAgendaSongs, readSongFile } from './serviceData';
import { canEditCategory, canUploadToStore, type SongPermissions } from './songs/access';
import { categoryIdOf, toArrangementDetails } from './songs/catalog';
import { CHORDPRO_TIMEOUT_MS, decodeText, isChordPro, MAX_CHORDPRO_BYTES } from './songs/chordpro';

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const asArray = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObject) : []);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);

/** Agendas / files read at the same time. */
const CONCURRENCY = 6;

export function toLiveEvent(raw: Raw, songs = 0): LiveEvent {
  return { id: num(raw.id), name: str(raw.name), startDate: str(raw.startDate), endDate: str(raw.endDate), songs };
}

/** Runs `fn` over `items` with at most `limit` calls at once; keeps the order. */
export async function mapLimited<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const result: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      result[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return result;
}

/** The agenda items that are songs, in agenda order. */
function agendaSongItems(agenda: unknown): Raw[] {
  return asArray(isObject(agenda) ? agenda.items : [])
    .filter((i) => isObject(i.song) && num((i.song as Raw).songId) > 0)
    .sort((a, b) => num(a.position) - num(b.position));
}

/** How many songs the event's agenda lists; 0 when there is no agenda or the user may not see it. */
async function countAgendaSongs(ctx: ChurchToolsContext, event: Raw): Promise<number> {
  try {
    return agendaSongItems((await readAgenda(ctx, num(event.id), event)).value).length;
  } catch (err) {
    const status = getStatus(err);
    if (status === 404 || status === 403) return 0;
    throw err;
  }
}

/** The events with their song counts; events without songs are left out. */
export async function withSongs(ctx: ChurchToolsContext, events: Raw[]): Promise<LiveEvent[]> {
  const counted = await mapLimited(events, CONCURRENCY, async (e) => toLiveEvent(e, await countAgendaSongs(ctx, e)));
  return counted.filter((e) => e.songs > 0);
}

interface CtFile { name: string; fileUrl: string; version: string }
interface CtArrangement extends ArrangementDetails { id: number; name: string; isDefault: boolean; files: CtFile[] }
interface CtSong { id: number; name: string; categoryId: number | null; arrangements: CtArrangement[] }

function toArrangement(raw: Raw): CtArrangement {
  return {
    id: num(raw.id),
    name: str(raw.name),
    isDefault: raw.isDefault === true,
    ...toArrangementDetails(raw),
    files: asArray(raw.files).map((f) => ({ name: str(f.name), fileUrl: str(f.fileUrl), version: fileVersion(f) })),
  };
}
const toSong = (raw: Raw): CtSong => ({
  id: num(raw.id),
  name: str(raw.name),
  categoryId: isObject(raw.category) ? categoryIdOf(raw.category.id) : null,
  arrangements: asArray(raw.arrangements).map(toArrangement),
});

/** Downloads a ChordPro file. A web page in its place (login, error) is an error and must not get into the cache. */
async function downloadChordPro(jar: ChurchToolsContext['jar'], file: CtFile): Promise<Uint8Array> {
  const { bytes } = await downloadChurchToolsFile(jar, resolveChurchToolsUrl(file.fileUrl), {
    name: file.name,
    maxBytes: MAX_CHORDPRO_BYTES,
    timeoutMs: CHORDPRO_TIMEOUT_MS,
  });
  if (/^\s*<(!doctype|html)/i.test(decodeText(bytes.subarray(0, 100)))) throw new HttpError(502, (m) => m.fileLoadFailed(file.name));
  return bytes;
}

interface LoadedChordPro { chordPro: LiveChordPro | null; status: LiveChordProStatus }

/**
 * Reads the song's ChordPro text: the planned arrangement's file first, then the default arrangement's,
 * then any other arrangement's. Errors other than an expired session are reported as 'failed', not thrown.
 */
async function loadChordPro(jar: ChurchToolsContext['jar'], song: CtSong | undefined, planned: CtArrangement | undefined): Promise<LoadedChordPro> {
  const others = (song?.arrangements ?? []).filter((a) => a !== planned).sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  const candidates = [planned, ...others].flatMap((arr) =>
    (arr?.files ?? []).filter((f) => isChordPro(f.name)).map((file) => ({ file, arr: arr as CtArrangement })),
  );
  if (!candidates.length) return { chordPro: null, status: 'missing' };
  for (const { file, arr } of candidates) {
    try {
      const text = decodeText(await readSongFile(file.fileUrl, file.version, () => downloadChordPro(jar, file)));
      if (!text.trim()) continue;
      return { chordPro: { file: file.name, arrangement: arr.name, arrangementId: arr.id, otherArrangement: arr !== planned, text }, status: 'ok' };
    } catch (err) {
      if (err instanceof HttpError && err.status === 401) throw err;
      console.error(`[live] could not load ${file.name}: ${err instanceof Error ? err.message : 'unknown error'}`);
    }
  }
  return { chordPro: null, status: 'failed' };
}

/** Whether to offer the editor for a song. Without a category in the song list, the editor itself checks when it opens. */
function mayEdit(permissions: SongPermissions | null, song: CtSong | undefined): boolean {
  if (!permissions || !song) return false;
  return song.categoryId === null ? canUploadToStore(permissions) : canEditCategory(permissions, song.categoryId);
}

/**
 * The event's songs in agenda order, each with its ChordPro text (if any).
 * `event`: from `readEvent`. `permissions`: the user's song permissions, null if they could not be read (nothing is
 * editable then). The returned `at` is when ChurchTools sent the older of the agenda and its songs.
 */
export async function loadLiveSongs(
  ctx: ChurchToolsContext,
  eventId: number,
  event: Raw | null,
  permissions: SongPermissions | null,
  concurrency = CONCURRENCY,
): Promise<{ songs: LiveSong[]; at: number }> {
  let agenda: Cached<unknown>, songsRaw: Cached<unknown>;
  try {
    [agenda, songsRaw] = await Promise.all([readAgenda(ctx, eventId, event), readAgendaSongs(ctx, eventId, event)]);
  } catch (err) {
    if (getStatus(err) === 404) return { songs: [], at: Date.now() }; // no agenda
    throw err;
  }
  const songs = new Map(asArray(songsRaw.value).map(toSong).map((s) => [s.id, s]));
  const items = agendaSongItems(agenda.value);

  const loaded = await mapLimited(items, concurrency, async (item) => {
    const ref = item.song as Raw;
    const songId = num(ref.songId);
    const arrangementId = num(ref.arrangementId);
    const song = songs.get(songId);
    const arr = song?.arrangements.find((a) => a.id === arrangementId) ?? song?.arrangements[0];
    const { chordPro, status } = await loadChordPro(ctx.jar, song, arr);
    return {
      position: items.indexOf(item) + 1,
      songId,
      arrangementId,
      title: song?.name || str(ref.title) || str(item.title),
      arrangement: arr?.name || str(ref.arrangement),
      key: arr?.key ?? null,
      bpm: arr?.bpm ?? null,
      beat: arr?.beat ?? null,
      chordPro,
      chordProStatus: status,
      canEdit: mayEdit(permissions, song),
    } satisfies LiveSong;
  });
  return { songs: loaded, at: Math.min(agenda.at, songsRaw.at) };
}

// --- preloading ----------------------------------------------------------------------

/** Setlists of this many days ahead are loaded before anybody opens them. */
const PRELOAD_DAYS = 28;
/** An event is not preloaded again within this time (opening it reads its current state anyway). */
const PRELOAD_AGAIN_MS = 15 * 60_000;
const PRELOAD_CONCURRENCY = 2;
const PRELOAD_KEY = Symbol.for('event-song-downloader.preload');

interface PreloadState { running: boolean; done: Map<string, number> }

function preloads(): PreloadState {
  const g = globalThis as unknown as Record<symbol, PreloadState | undefined>;
  return (g[PRELOAD_KEY] ??= { running: false, done: new Map() });
}

/**
 * Loads the setlists of the next weeks with their chord sheets into the cache, in the background: one event after the
 * other so ChurchTools is not flooded, and not at all while it refuses requests. Never throws.
 */
export async function preloadSetlists(ctx: ChurchToolsContext, events: Raw[]): Promise<void> {
  const state = preloads();
  if (state.running) return;
  state.running = true;
  try {
    const now = Date.now();
    for (const [key, at] of state.done) if (now - at > PRELOAD_AGAIN_MS) state.done.delete(key);
    for (const event of events) {
      if (Date.parse(str(event.startDate)) > now + PRELOAD_DAYS * 86_400_000) continue;
      const key = await audienceKey(ctx, num(event.id), event);
      if (state.done.has(key)) continue;
      if (isRateLimited()) return;
      await loadLiveSongs(ctx, num(event.id), event, null, PRELOAD_CONCURRENCY);
      state.done.set(key, Date.now());
    }
  } catch (err) {
    console.error(`[live] preloading stopped: ${describeError(err)}`);
  } finally {
    state.running = false;
  }
}
