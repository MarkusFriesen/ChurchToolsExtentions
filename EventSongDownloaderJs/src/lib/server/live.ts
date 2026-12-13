// Reads what the Live section needs from ChurchTools: events with songs, and an event's songs with their
// ChordPro text. The ChordPro files are downloaded here (with the user's session) so the device gets the
// whole setlist in one response and can keep it for offline use.

import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import type { CookieJar } from 'tough-cookie';
import type { LiveChordPro, LiveChordProStatus, LiveEvent, LiveSong } from '@/lib/liveTypes';
import { getStatus } from './churchtools';
import { downloadChurchToolsFile, resolveChurchToolsUrl } from './download';
import { HttpError } from './http';

type Raw = Record<string, unknown>;
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const asArray = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObject) : []);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);

/** File endings of ChordPro files. */
export const CHORDPRO_EXTENSIONS = ['.cho', '.chordpro', '.chopro', '.crd'];
const isChordPro = (name: string) => CHORDPRO_EXTENSIONS.some((ext) => name.toLowerCase().endsWith(ext));

/** A ChordPro file is plain text: a few hundred KB is far more than any song needs. */
const MAX_CHORDPRO_BYTES = 512 * 1024;
const CHORDPRO_TIMEOUT_MS = 15_000;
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
async function countAgendaSongs(client: ChurchToolsClient, eventId: number): Promise<number> {
  try {
    return agendaSongItems(await client.get<unknown>(`/events/${eventId}/agenda`)).length;
  } catch (err) {
    const status = getStatus(err);
    if (status === 404 || status === 403) return 0;
    throw err;
  }
}

/** The events with their song counts; events without songs are left out. */
export async function withSongs(client: ChurchToolsClient, events: Raw[]): Promise<LiveEvent[]> {
  const counted = await mapLimited(events, CONCURRENCY, async (e) => toLiveEvent(e, await countAgendaSongs(client, num(e.id))));
  return counted.filter((e) => e.songs > 0);
}

interface CtFile { name: string; fileUrl: string }
interface CtArrangement { id: number; name: string; isDefault: boolean; key: string | null; bpm: number | null; beat: string | null; files: CtFile[] }
interface CtSong { id: number; name: string; arrangements: CtArrangement[] }

function toArrangement(raw: Raw): CtArrangement {
  // `tempo` is the current field, `bpm` its older (string) alias
  const bpm = Number(String(raw.tempo ?? raw.bpm ?? '').replace(',', '.'));
  return {
    id: num(raw.id),
    name: str(raw.name),
    isDefault: raw.isDefault === true,
    key: str(raw.keyOfArrangement ?? raw.key).trim() || null,
    bpm: Number.isFinite(bpm) && bpm > 0 && bpm < 400 ? bpm : null,
    beat: str(raw.beat).replace(/\s/g, '') || null,
    files: asArray(raw.files).map((f) => ({ name: str(f.name), fileUrl: str(f.fileUrl) })),
  };
}
const toSong = (raw: Raw): CtSong => ({ id: num(raw.id), name: str(raw.name), arrangements: asArray(raw.arrangements).map(toArrangement) });

function decodeText(bytes: Uint8Array): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder('windows-1252').decode(bytes);
  }
  return text.replace(/^﻿/, '');
}

interface LoadedChordPro { chordPro: LiveChordPro | null; status: LiveChordProStatus }

/**
 * Downloads the song's ChordPro text: the planned arrangement's file first, then the default arrangement's,
 * then any other arrangement's. Errors other than an expired session are reported as 'failed', not thrown.
 */
async function loadChordPro(jar: CookieJar, song: CtSong | undefined, planned: CtArrangement | undefined): Promise<LoadedChordPro> {
  const others = (song?.arrangements ?? []).filter((a) => a !== planned).sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
  const candidates = [planned, ...others].flatMap((arr) =>
    (arr?.files ?? []).filter((f) => isChordPro(f.name)).map((file) => ({ file, arr: arr as CtArrangement })),
  );
  if (!candidates.length) return { chordPro: null, status: 'missing' };
  for (const { file, arr } of candidates) {
    try {
      const { bytes } = await downloadChurchToolsFile(jar, resolveChurchToolsUrl(file.fileUrl), {
        name: file.name,
        maxBytes: MAX_CHORDPRO_BYTES,
        timeoutMs: CHORDPRO_TIMEOUT_MS,
      });
      const text = decodeText(bytes);
      if (!text.trim()) continue;
      return { chordPro: { file: file.name, arrangement: arr.name, otherArrangement: arr !== planned, text }, status: 'ok' };
    } catch (err) {
      if (err instanceof HttpError && err.status === 401) throw err;
      console.error(`[live] could not load ${file.name}: ${err instanceof Error ? err.message : 'unknown error'}`);
    }
  }
  return { chordPro: null, status: 'failed' };
}

/** The event's songs in agenda order, each with its ChordPro text (if any). */
export async function loadLiveSongs(client: ChurchToolsClient, jar: CookieJar, eventId: number): Promise<LiveSong[]> {
  let agenda: unknown, songsRaw: unknown;
  try {
    [agenda, songsRaw] = await Promise.all([
      client.get<unknown>(`/events/${eventId}/agenda`),
      client.get<unknown>(`/events/${eventId}/agenda/songs`),
    ]);
  } catch (err) {
    if (getStatus(err) === 404) return []; // no agenda
    throw err;
  }
  const songs = new Map(asArray(songsRaw).map(toSong).map((s) => [s.id, s]));
  const items = agendaSongItems(agenda);

  return mapLimited(items, CONCURRENCY, async (item) => {
    const ref = item.song as Raw;
    const songId = num(ref.songId);
    const arrangementId = num(ref.arrangementId);
    const song = songs.get(songId);
    const arr = song?.arrangements.find((a) => a.id === arrangementId) ?? song?.arrangements[0];
    const { chordPro, status } = await loadChordPro(jar, song, arr);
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
    } satisfies LiveSong;
  });
}
