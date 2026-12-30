// The words that ClickTrack on this computer has for the sections of its click tracks, if somebody has entered them:
// they say best what is sung in a section. Nothing waits for them, neither a cue nor a slide: they are asked for
// meanwhile, and until they are there, or if there are none, it goes without.

import type { CueSection, LiveCue, PlayedSection } from '@/lib/pageCue';
import { getHubClickTrackUrl } from '../../config';
import { asArray, isObject, str } from '../../raw';
import { readLimited } from '../../readLimited';

/** Click tracks may be handed over later, or again. */
const ASK_AGAIN_MS = 60_000;
const TIMEOUT_MS = 1500;
const MAX_BYTES = 4 * 1024 * 1024;

interface TrackSection extends Partial<Record<keyof CueSection, unknown>> { words: string }
interface Known { askedAt: number; songs: { songId: unknown; arrangementId: unknown; sections: TrackSection[] }[] }

// on globalThis: routes and pages are separate bundles
const global = globalThis as typeof globalThis & { __hubTrackWords?: Map<number, Known> };
const events: Map<number, Known> = (global.__hubTrackWords ??= new Map());

function readSongs(setlist: unknown): Known['songs'] {
  return asArray(isObject(setlist) ? setlist.songs : null).map(({ songId, arrangementId, track }) => ({
    songId,
    arrangementId,
    sections: asArray(isObject(track) ? track.sections : null)
      .map(({ kind, n, lyrics }) => ({ kind, n, words: str(lyrics) })),
  }));
}

/** The setlist of an event in ClickTrack, without a code, as this is its computer; none if it does not have it. */
async function load(hub: string, eventId: number): Promise<Known['songs']> {
  const response = await fetch(`${hub}/api/events/${eventId}/setlist`, {
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.ok) {
    const bytes = await readLimited(response, MAX_BYTES);
    if (!bytes) throw new Error('the answer is too large');
    return readSongs(JSON.parse(new TextDecoder().decode(bytes)));
  }
  await response.body?.cancel();
  if (response.status === 404) return [];
  throw new Error(`status ${response.status}`);
}

/** Asks ClickTrack for the words of an event, if it was not asked lately. Returns at once and never throws. */
export function askForWords(eventId: number): void {
  const hub = getHubClickTrackUrl();
  const known = events.get(eventId);
  if (!hub || (known && performance.now() - known.askedAt < ASK_AGAIN_MS)) return;
  const entry: Known = { askedAt: performance.now(), songs: known?.songs ?? [] };
  events.set(eventId, entry);
  // not running, or an older one: what is known stays
  load(hub, eventId).then((songs) => { entry.songs = songs; }).catch(() => undefined);
}

/** The words of a section of the song that plays, as far as they are known now; null if there are none. */
export function ownWords(
  eventId: number, { songId, arrangementId }: LiveCue, { index, kind, n }: PlayedSection,
): string | null {
  askForWords(eventId);
  const song = events.get(eventId)?.songs
    .find((s) => s.songId === songId && s.arrangementId === arrangementId);
  const section = song?.sections[index];
  // the phone may still play an older version of the track
  return section?.kind === kind && section.n === n && section.words.trim() ? section.words : null;
}
