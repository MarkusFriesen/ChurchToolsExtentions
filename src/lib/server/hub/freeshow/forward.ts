// Passes the click cues on to FreeShow: the slide of a section is on the projector shortly before its first click. The
// cue route only drops a cue here and never waits.

import type { StreamedCue } from '@/lib/liveTypes';
import { findSong } from '@/lib/client/liveSync/positions';
import { getFreeShowLeadMs, getFreeShowUrl } from '../../config';
import { readSnapshot } from '../snapshots';
import { FreeShowError, selectSlide, slideOnScreen } from './client';
import { Forwarder, type Job } from './forwarder';
import type { Target } from './projector';
import { findShow } from './songs';

async function find({ eventId, cue, section }: Job): Promise<Target | null> {
  const songs = (await readSnapshot(eventId))?.setlist.songs ?? [];
  const song = songs[findSong(songs, { ...cue, index: songs.length })];
  const show = song && (await findShow(song));
  const found = show?.match.slidesFor(section);
  return show && found?.length ? { showId: show.showId, found } : null;
}

/** `failed`: sections that FreeShow did not get since the start, as it did not answer. */
interface Store { failed: number; forwarder?: Forwarder }

// on globalThis: routes and pages are separate bundles
const global = globalThis as typeof globalThis & { __hubFreeShowCues?: Store };
const store: Store = (global.__hubFreeShowCues ??= { failed: 0 });

export const failedCues = (): number => store.failed;

/** Takes a cue for a prepared event; returns at once and never throws. Does nothing without HUB_FREESHOW_URL. */
export function forwardCue(eventId: number, cue: StreamedCue): void {
  if (!getFreeShowUrl()) return;
  store.forwarder ??= new Forwarder({
    find,
    screen: slideOnScreen,
    select: selectSlide,
    failed: (err) => {
      store.failed++;
      if (!(err instanceof FreeShowError)) console.error(`[hub] slide not shown: ${(err as Error).message}`);
    },
  });
  store.forwarder.take(eventId, cue, getFreeShowLeadMs());
}
