// Sets up the prepared events in FreeShow: a project for each, with a show for every song in the order of the setlist.
// A show that FreeShow has is left as it is, unless an earlier import has made it and it would have other slides now
// (updateShow.ts); what is in the project stays.

import type { FreeShowImport, ImportProblem, LiveSong } from '@/lib/liveTypes';
import type { Snapshot } from '../snapshots';
import {
  addToProject, createProject, createShow, openProject, openShow, projectsNow, showNamesNow, showNow,
} from './client';
import { findProject, projectIdOf, projectNameOf } from './serviceProject';
import { readSlides, type Project, type ShowName, type Slide } from './show';
import { showTextOf } from './showText';
import { namesakes, showIdOf } from './songs';
import { lettersOf } from './text';
import { updateShow } from './updateShow';
import { attempt, waitFor } from './waitFor';

/** The new show among the names and its slides; null if it has not come in time. */
function waitForShow(song: LiveSong, before: ShowName[]): Promise<{ id: string; slides: Slide[] } | null> {
  const old = new Set(before.map(({ id }) => id));
  return waitFor(async () => {
    const made = (await showNamesNow()).find((show) => !old.has(show.id) && namesakes([show], song).length);
    return made && { id: made.id, slides: readSlides(await showNow(made.id)) };
  });
}

const letters = (slides: Slide[]) => lettersOf(slides.flat().join(' ')).plain;

/** `showId`: the show of the song, if there is one now; `imported`: it is new; `updated`: it has got new slides. */
interface Outcome { showId?: string; imported?: true; updated?: true; problem?: ImportProblem }

/** Makes sure that FreeShow has the song. A new show gets into the open project, after the show `after`. */
async function importSong(song: LiveSong, project: Project, after?: string): Promise<Outcome> {
  const names = await showNamesNow();
  const showId = await showIdOf(song);
  if (showId) return { showId, ...await updateShow(song, showId) };
  if (song.chordProStatus !== 'ok' || !song.chordPro) return { problem: 'noSheet' };
  if (namesakes(names, song).length) return { problem: 'nameTaken' };
  const show = showTextOf(song.title, song.chordPro.text);
  if (!show) return { problem: 'noWords' };
  await openProject(project.id);
  if (after) await openShow(after);
  await attempt(createShow(song.title, show.text));
  const made = await waitForShow(song, names);
  if (!made) return { problem: 'notCreated' };
  // the same words, however FreeShow has divided them
  const whole = letters(made.slides) === letters(show.slides);
  return { showId: made.id, imported: true, ...(!whole && { problem: 'incomplete' }) };
}

/** The project of the event, made if there is none; null if FreeShow does not make it. */
async function projectFor({ setlist: { event } }: Snapshot, events: Snapshot[]) {
  const name = projectNameOf(event, events);
  const known = findProject(await projectsNow(), event, name);
  if (known) return { project: known, isNew: false };
  await attempt(createProject(projectIdOf(event), name));
  const project = await waitFor(async () => findProject(await projectsNow(), event, name));
  return project && { project, isNew: true };
}

async function importAll(events: Snapshot[]): Promise<FreeShowImport> {
  const result: FreeShowImport = { imported: [], updated: [], projects: [], failed: [] };
  const fail = (title: string, problem: ImportProblem) => {
    // a song without a sheet can be in several events
    if (!result.failed.some((f) => f.title === title && f.problem === problem)) result.failed.push({ title, problem });
  };
  const opened: string[] = [];
  for (const snapshot of events.filter(({ setlist }) => setlist.songs.length)) {
    const made = await projectFor(snapshot, events);
    if (!made) {
      fail(projectNameOf(snapshot.setlist.event, events), 'noProject');
      break;
    }
    const { project, isNew } = made;
    opened.push(project.id);
    let after = project.shows.at(-1);
    let changed = isNew;
    let hangs = false;
    // one after the other: a new show gets its place after the one before it
    for (const song of snapshot.setlist.songs) {
      const { showId, imported, updated, problem } = await importSong(song, project, after);
      if (imported) result.imported.push(song.title);
      if (updated) result.updated.push(song.title);
      if (problem) fail(song.title, problem);
      // FreeShow does not do what it is told: not five seconds for every other song, too
      hangs = problem === 'notCreated' || problem === 'notUpdated';
      if (hangs) break;
      if (!showId) continue;
      after = showId;
      if (imported) {
        const now = (await projectsNow()).find(({ id }) => id === project.id);
        // somebody has opened another project meanwhile
        if (!now?.shows.includes(showId)) await addToProject(project.id, showId);
      } else if (isNew || !project.shows.includes(showId)) {
        // a new project has a song as often as the setlist, one that is there may have been changed by hand
        await addToProject(project.id, showId);
      } else {
        continue;
      }
      changed = true;
    }
    if (changed) result.projects.push(project.name);
    if (hangs) break;
  }
  // the next service, if there are several
  if (opened.length) await openProject(opened[0]);
  return result;
}

// on globalThis: routes and pages are separate bundles
const global = globalThis as typeof globalThis & { __hubFreeShowImport?: Promise<FreeShowImport> };

/** Sets up these events in FreeShow. A second click meanwhile gets the result of the first. */
export function importEvents(events: Snapshot[]): Promise<FreeShowImport> {
  global.__hubFreeShowImport ??= importAll(events).finally(() => { global.__hubFreeShowImport = undefined; });
  return global.__hubFreeShowImport;
}
