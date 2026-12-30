// Passes the click cues on to FreeShow: the slide of a section is on the projector shortly before its first click. The
// cue route only drops a cue here and never waits.

import type { StreamedCue } from '@/lib/pageCue';
import { findSong } from '@/lib/client/liveSync/positions';
import { getFreeShowLeadMs, getFreeShowUrl } from '../../config';
import { readSnapshot } from '../snapshots';
import { FreeShowError, openShow, selectSlide, showSlides, slideOnScreen } from './client';
import { Forwarder, type Job } from './forwarder';
import type { Target } from './projector';
import { findShow, showIdOf } from './songs';
import { ownWords } from './trackWords';

const FIRST_SLIDE = [{ slides: [0], letters: [0] }];

async function find({ eventId, cue, song: sections, section }: Job): Promise<Target | null> {
  const songs = (await readSnapshot(eventId))?.setlist.songs ?? [];
  const song = songs[findSong(songs, { ...cue, index: songs.length })];
  if (!song) return null;
  if (!section) {
    const showId = await showIdOf(song);
    return showId === null ? null : { showId, found: (await showSlides(showId)).length ? FIRST_SLIDE : [] };
  }
  const show = await findShow(song);
  const own = ownWords(eventId, cue, section);
  return show && { showId: show.showId, found: show.match.pathsFor(section, sections, own).paths };
}

/** `failed`: sections that FreeShow did not get since the start, as it did not answer. */
interface Store { failed: number; forwarder?: Forwarder }

// on globalThis: routes and pages are separate bundles
const global = globalThis as typeof globalThis & { __hubFreeShowCues?: Store };
const store: Store = (global.__hubFreeShowCues ??= { failed: 0 });

export const failedCues = (): number => store.failed;

/** Whether the click moves the slides right now. */
export const clickPlays = (): boolean => store.forwarder?.plays ?? false;

/** Takes a cue for a prepared event; returns at once and never throws. Does nothing without HUB_FREESHOW_URL. */
export function forwardCue(eventId: number, cue: StreamedCue): void {
  if (!getFreeShowUrl()) return;
  store.forwarder ??= new Forwarder({
    find,
    screen: slideOnScreen,
    select: selectSlide,
    open: openShow,
    now: () => performance.now(),
    failed: (err) => {
      store.failed++;
      if (!(err instanceof FreeShowError)) console.error(`[hub] slide not shown: ${(err as Error).message}`);
    },
  });
  store.forwarder.take(eventId, cue, getFreeShowLeadMs());
}
