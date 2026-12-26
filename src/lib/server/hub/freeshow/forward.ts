// Passes the click cues on to FreeShow: the slide of a section is on the projector shortly before its first click. The
// cue route only drops a cue here and never waits. FreeShow gets one request after the other; when a newer section is
// due meanwhile, the older one is dropped.

import type { CueSection, LiveCue } from '@/lib/liveTypes';
import { findSong } from '@/lib/client/liveSync/positions';
import { getFreeShowLeadMs, getFreeShowUrl } from '../../config';
import { readSnapshot } from '../snapshots';
import { FreeShowError, selectSlide, slideOnScreen } from './client';
import { pickSlide, slidesFor } from './match';
import { nextStep, NO_RUN, type Run } from './schedule';
import { findShow } from './songs';

interface Job {
  eventId: number;
  cue: LiveCue;
  section: CueSection;
  /** The song starts with it. */
  opens: boolean;
}

interface Store {
  run: Run;
  timer?: ReturnType<typeof setTimeout>;
  /** The section to show next; a newer one takes its place. */
  wanted: Job | null;
  /** The section FreeShow is asked for now. */
  current: Job | null;
  working: boolean;
  /** Sections that FreeShow did not get since the start, as it did not answer. */
  failed: number;
}

// on globalThis: routes and pages are separate bundles
const global = globalThis as typeof globalThis & { __hubFreeShowCues?: Store };
const store: Store =
  (global.__hubFreeShowCues ??= { run: NO_RUN, wanted: null, current: null, working: false, failed: 0 });

export const failedCues = (): number => store.failed;

async function showSection(job: Job): Promise<void> {
  const songs = (await readSnapshot(job.eventId))?.setlist.songs ?? [];
  const song = songs[findSong(songs, { ...job.cue, index: songs.length })];
  const show = song && (await findShow(song));
  if (!show) return;
  const found = slidesFor(job.section, show.sheet, show.slides);
  if (!found.length) return;
  const screen = await slideOnScreen();
  const shown = screen?.showId === show.showId ? screen.index : null;
  const index = pickSlide(found, job.opens ? null : shown);
  // the click has stopped or gone on while FreeShow was asked
  if (index === null || index === shown || store.current !== job || store.wanted) return;
  await selectSlide(show.showId, index);
}

async function work(): Promise<void> {
  if (store.working) return;
  store.working = true;
  while (store.wanted) {
    const job = store.wanted;
    store.wanted = null;
    store.current = job;
    try {
      await showSection(job);
    } catch (err) {
      store.failed++;
      if (!(err instanceof FreeShowError)) console.error(`[hub] slide not shown: ${(err as Error).message}`);
    }
  }
  store.current = null;
  store.working = false;
}

function want(job: Job): void {
  store.wanted = job;
  void work();
}

/** Takes a cue for a prepared event; returns at once and never throws. Does nothing without HUB_FREESHOW_URL. */
export function forwardCue(eventId: number, cue: LiveCue): void {
  if (!getFreeShowUrl()) return;
  const step = nextStep(store.run, cue, getFreeShowLeadMs());
  if (!step) return;
  store.run = step.run;
  if (step.keep) return;
  clearTimeout(store.timer);
  if (step.stop) {
    store.wanted = store.current = null;
    return;
  }
  const { show, later } = step;
  if (show) want({ eventId, cue, ...show });
  if (!later) return;
  store.timer = setTimeout(() => {
    store.run = { ...store.run, shown: later.index };
    want({ eventId, cue, section: later.section, opens: later.opens });
  }, later.inMs);
}
