// Brings a show that an earlier import has made up to date: today's slides instead of its own, in the same show.

import type { ImportProblem, LiveSong } from '@/lib/liveTypes';
import type { Raw } from '../../raw';
import { keptShow, setShow, showNow, slideOnScreen } from './client';
import { clickPlays } from './forward';
import { earlierGroups } from './earlierGroups';
import { sheetOf } from './matchCache';
import { withNewSlides } from './newSlides';
import { readSlides } from './show';
import { showTextOf } from './showText';
import { attempt, sleep, waitFor } from './waitFor';

/**
 * If FreeShow had to load a show for an answer, it takes all changes for saved a moment later (its loadShows): the new
 * slides must come after that, or it would not ask to save them.
 */
const LOADED_MS = 400;

/** The show with the slides of today; null if it has them, or is not the import's own. */
function newShow(song: LiveSong, show: unknown): Raw | null {
  if (song.chordProStatus !== 'ok' || !song.chordPro) return null;
  const { text } = song.chordPro;
  const planned = showTextOf(song.title, text);
  return planned && withNewSlides(show, planned.sections, earlierGroups(sheetOf(text).sections), Date.now());
}

/** The hub page asks every few seconds: what was found out about a show, as long as FreeShow has no other one. */
const known = new WeakMap<object, { text?: string; outdated: boolean }>();

/** Whether the show, as it was read last, would get other slides. */
export function isOutdated(song: LiveSong, showId: string): boolean {
  const show = keptShow(showId);
  if (!show) return false;
  const text = song.chordPro?.text;
  let found = known.get(show);
  if (!found || found.text !== text) {
    found = { text, outdated: newShow(song, show) !== null };
    known.set(show, found);
  }
  return found.outdated;
}

/** Nothing under a running service: neither what is on the screen, nor any show while the click turns slides. */
async function inUse(showId: string): Promise<ImportProblem | null> {
  if (clickPlays()) return 'clickPlays';
  return (await slideOnScreen())?.showId === showId ? 'onScreen' : null;
}

/** Gives the show of the song its new slides, if it needs any. */
export async function updateShow(
  song: LiveSong, showId: string,
): Promise<{ updated?: true; problem?: ImportProblem }> {
  if (!newShow(song, await showNow(showId))) return {};
  await sleep(LOADED_MS);
  // as it is now: somebody may have changed it meanwhile
  const show = newShow(song, await showNow(showId));
  if (!show) return {};
  const problem = await inUse(showId);
  if (problem) return { problem };
  await attempt(setShow(showId, show));
  const wanted = JSON.stringify(readSlides(show));
  const done = await waitFor(async () => JSON.stringify(readSlides(await showNow(showId))) === wanted || undefined);
  return done ? { updated: true } : { problem: 'notUpdated' };
}
