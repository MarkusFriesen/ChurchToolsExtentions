import { getFreeShowUrl } from '../../config';
import type { Snapshot } from '../snapshots';
import { projectsNow, slideOnScreen } from './client';
import { failedCues } from './forward';
import { findProject, projectNameOf } from './serviceProject';
import { findShow, showIdOf } from './songs';
import { askForWords } from './trackWords';
import { isOutdated } from './updateShow';

/** From good to bad: the worst event counts. */
const SERVICES = ['none', 'complete', 'outdated', 'incomplete'] as const;
type Services = typeof SERVICES[number];

export interface FreeShowStatus {
  /** Off: HUB_FREESHOW_URL is not set. */
  state: 'off' | 'ok' | 'unreachable';
  /** Sections whose slide could not be shown since the start, as FreeShow did not answer. */
  failed: number;
  /** Songs without a show in FreeShow, by event; only events that have some. */
  unmatched: { event: number; songs: string[] }[];
  /**
   * Whether each event has its project with all its songs (importSongs.ts); 'outdated': it has, but there are shows
   * that would get other slides now (updateShow.ts); 'none': there are no songs.
   */
  services: Services;
}

/** The hub page asks every few seconds: FreeShow need not send all shows each time. */
const SLIDES_FRESH_MS = 20_000;

/** Whether FreeShow is there and has the songs of these events. */
export async function freeShowStatus(events: Snapshot[]): Promise<FreeShowStatus> {
  const status: FreeShowStatus = { state: 'off', failed: failedCues(), unmatched: [], services: 'none' };
  if (!getFreeShowUrl()) return status;
  try {
    await slideOnScreen();
    const projects = await projectsNow();
    // one event after the other: FreeShow may be busy with a slide
    for (const { setlist: { event, songs } } of events) {
      if (!songs.length) continue;
      askForWords(event.id); // before the first song starts
      const shows = await Promise.all(songs.map((song) => findShow(song, SLIDES_FRESH_MS)));
      // a song may be planned twice
      const missing = [...new Set(songs.filter((_, i) => !shows[i]).map((song) => song.title))];
      if (missing.length) status.unmatched.push({ event: event.id, songs: missing });
      const inProject = findProject(projects, event, projectNameOf(event, events))?.shows ?? [];
      const ids = await Promise.all(songs.map((song) => showIdOf(song, SLIDES_FRESH_MS)));
      const complete = ids.every((id) => id !== null && inProject.includes(id));
      const outdated = songs.some((song, i) => ids[i] !== null && isOutdated(song, ids[i]));
      const state = !complete ? 'incomplete' : outdated ? 'outdated' : 'complete';
      if (SERVICES.indexOf(state) > SERVICES.indexOf(status.services)) status.services = state;
    }
    return { ...status, state: 'ok' };
  } catch {
    return { ...status, state: 'unreachable', unmatched: [], services: 'none' };
  }
}
