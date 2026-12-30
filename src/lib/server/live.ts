// Reads what the Live section needs from the church's source: events with songs, and an event's songs with their
// ChordPro text. The ChordPro files are read here (from the cache, or with the user's session) so the device gets the
// whole setlist in one response and can keep it for offline use.

import type { LiveChordPro, LiveChordProStatus, LiveEvent, LiveSong } from '@/lib/liveTypes';
import type { Agenda, AgendaItem, AgendaItemSong } from '@/lib/types';
import { describeError, getStatus } from './errors';
import { HttpError } from './http';
import { CHORDPRO_TIMEOUT_MS, decodeText, isChordPro, MAX_CHORDPRO_BYTES } from './songs/chordpro';
import { canEditCategory, canUploadToStore, type SongPermissions } from './songs/permissions';
import type { ChurchSource, Service, ServiceArrangement, ServiceFile, ServiceSong } from './source/types';

/** Agendas / files read at the same time. */
const CONCURRENCY = 6;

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

type SongItem = AgendaItem & { song: AgendaItemSong };

/** The agenda items that are songs, in agenda order. */
const agendaSongItems = (agenda: Agenda): SongItem[] => agenda.items.filter((i): i is SongItem => !!i.song);

/** How many songs the event's agenda lists; 0 when there is no agenda or the user may not see it. */
async function countAgendaSongs(source: ChurchSource, serviceId: number): Promise<number> {
  try {
    const agenda = await source.getAgenda(serviceId);
    return agenda ? agendaSongItems(agenda.value).length : 0;
  } catch (err) {
    if (getStatus(err) === 403) return 0;
    throw err;
  }
}

/** The events with their song counts; events without songs are left out. */
export async function withSongs(source: ChurchSource, services: Service[]): Promise<LiveEvent[]> {
  const counted = await mapLimited(services, CONCURRENCY, async (service) => ({
    ...service,
    songs: await countAgendaSongs(source, service.id),
  }));
  return counted.filter((e) => e.songs > 0);
}

/** A web page in place of a ChordPro file (login, error) is an error and must not get into the cache. */
const refuseWebPage = (file: ServiceFile) => (bytes: Uint8Array) => {
  if (/^\s*<(!doctype|html)/i.test(decodeText(bytes.subarray(0, 100))))
    throw new HttpError(502, (m) => m.fileLoadFailed(file.name));
};

interface LoadedChordPro { chordPro: LiveChordPro | null; status: LiveChordProStatus }

/**
 * Reads the song's ChordPro text: the planned arrangement's file first, then the default arrangement's,
 * then any other arrangement's. Errors other than an expired session are reported as 'failed', or as `plannedFailed` of
 * the sheet found instead, not thrown.
 */
async function loadChordPro(
  source: ChurchSource,
  song: ServiceSong | undefined,
  planned: ServiceArrangement | undefined,
): Promise<LoadedChordPro> {
  const others = (song?.arrangements ?? [])
    .filter((a) => a !== planned)
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  const candidates = [planned, ...others].flatMap((arr) =>
    (arr?.files ?? []).filter((f) => isChordPro(f.name)).map((file) => ({ file, arr: arr as ServiceArrangement })),
  );
  if (!candidates.length) return { chordPro: null, status: 'missing' };
  let plannedFailed = false;
  for (const { file, arr } of candidates) {
    try {
      const bytes = await source.readFile(file, {
        maxBytes: MAX_CHORDPRO_BYTES,
        timeoutMs: CHORDPRO_TIMEOUT_MS,
        check: refuseWebPage(file),
      });
      const text = decodeText(bytes);
      if (!text.trim()) continue;
      const chordPro: LiveChordPro = {
        file: file.name, arrangement: arr.name, arrangementId: arr.id, otherArrangement: arr !== planned, text,
        ...(plannedFailed && { plannedFailed }),
      };
      return { chordPro, status: 'ok' };
    } catch (err) {
      if (err instanceof HttpError && err.status === 401) throw err;
      if (arr === planned) plannedFailed = true;
      console.error(`[live] could not load ${file.name}: ${err instanceof Error ? err.message : 'unknown error'}`);
    }
  }
  return { chordPro: null, status: 'failed' };
}

/**
 * Whether to offer the editor for a song. Without a category in the song list, the editor itself checks when it opens.
 */
function mayEdit(permissions: SongPermissions | null, song: ServiceSong | undefined): boolean {
  if (!permissions || !song) return false;
  return song.categoryId === null ? canUploadToStore(permissions) : canEditCategory(permissions, song.categoryId);
}

/**
 * The event's songs in agenda order, each with its ChordPro text (if any).
 * `permissions`: the user's song permissions, null if they could not be read (nothing is editable then). The returned
 * `at` is when the source sent the older of the agenda and its songs.
 */
export async function loadLiveSongs(
  source: ChurchSource,
  serviceId: number,
  permissions: SongPermissions | null,
  concurrency = CONCURRENCY,
): Promise<{ songs: LiveSong[]; at: number }> {
  const [agenda, agendaSongs] = await Promise.all([source.getAgenda(serviceId), source.getAgendaSongs(serviceId)]);
  if (!agenda || !agendaSongs) return { songs: [], at: Date.now() };
  const songs = new Map(agendaSongs.value.map((s) => [s.id, s]));
  const items = agendaSongItems(agenda.value);

  const loaded = await mapLimited(items, concurrency, async (item) => {
    const { songId, arrangementId, title, arrangement } = item.song;
    const song = songs.get(songId);
    const arr = song?.arrangements.find((a) => a.id === arrangementId) ?? song?.arrangements[0];
    const { chordPro, status } = await loadChordPro(source, song, arr);
    return {
      position: items.indexOf(item) + 1,
      songId,
      arrangementId,
      title: song?.name || title || item.title,
      arrangement: arr?.name || arrangement || '',
      key: arr?.key ?? null,
      bpm: arr?.bpm ?? null,
      beat: arr?.beat ?? null,
      chordPro,
      chordProStatus: status,
      canEdit: mayEdit(permissions, song),
    } satisfies LiveSong;
  });
  return { songs: loaded, at: Math.min(agenda.at, agendaSongs.at) };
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
 * other so the source is not flooded, and not at all while it refuses requests. Never throws.
 */
export async function preloadSetlists(source: ChurchSource, services: Service[]): Promise<void> {
  const state = preloads();
  if (state.running) return;
  state.running = true;
  try {
    const now = Date.now();
    for (const [key, at] of state.done) if (now - at > PRELOAD_AGAIN_MS) state.done.delete(key);
    for (const { id, startDate } of services) {
      if (Date.parse(startDate) > now + PRELOAD_DAYS * 86_400_000) continue;
      const key = await source.sharingKey(id);
      if (state.done.has(key)) continue;
      if (source.isBusy()) return;
      await loadLiveSongs(source, id, null, PRELOAD_CONCURRENCY);
      state.done.set(key, Date.now());
    }
  } catch (err) {
    console.error(`[live] preloading stopped: ${describeError(err)}`);
  } finally {
    state.running = false;
  }
}
