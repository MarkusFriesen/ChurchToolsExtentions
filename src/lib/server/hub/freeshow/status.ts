import { getFreeShowUrl } from '../../config';
import type { Snapshot } from '../snapshots';
import { slideOnScreen } from './client';
import { failedCues } from './forward';
import { findShow } from './songs';

export interface FreeShowStatus {
  /** Off: HUB_FREESHOW_URL is not set. */
  state: 'off' | 'ok' | 'unreachable';
  /** Sections whose slide could not be shown since the start, as FreeShow did not answer. */
  failed: number;
  /** Songs without a show in FreeShow, by event; only events that have some. */
  unmatched: { event: number; songs: string[] }[];
}

/** The hub page asks every few seconds: FreeShow need not send all shows each time. */
const SLIDES_FRESH_MS = 20_000;

/** Whether FreeShow is there and has the songs of these events. */
export async function freeShowStatus(events: Snapshot[]): Promise<FreeShowStatus> {
  const status: FreeShowStatus = { state: 'off', failed: failedCues(), unmatched: [] };
  if (!getFreeShowUrl()) return status;
  try {
    await slideOnScreen();
    // one event after the other: FreeShow may be busy with a slide
    for (const { setlist: { event, songs } } of events) {
      const shows = await Promise.all(songs.map((song) => findShow(song, SLIDES_FRESH_MS)));
      const missing = songs.filter((_, i) => !shows[i]).map((song) => song.title);
      if (missing.length) status.unmatched.push({ event: event.id, songs: missing });
    }
    return { ...status, state: 'ok' };
  } catch {
    return { ...status, state: 'unreachable', unmatched: [] };
  }
}
