// Plays the click track of a song as ClickTrack does, for a hub whose FreeShow has the given slides.

import type { TestContext } from 'node:test';
import { parseChordPro } from '@/lib/chordpro/parse';
import type { CueKind, PlannedSection } from '@/lib/pageCue';
import { matchOf } from '@/lib/server/hub/freeshow/matchCache';
import type { Slide } from '@/lib/server/hub/freeshow/show';
import type { TimedSection } from '@/lib/server/hub/freeshow/turns';
import { cue, setup } from './fakeProjector';

const BAR_MS = 2000;
const LEAD_MS = 1000;
const STEP_MS = 100;

/** A section of the track; `words`: its own ones. */
export interface TrackSection { name: string; bars: number; words?: string }

/** "verse 1" as the click names it. */
function named(name: string) {
  const [kind, n] = name.split(' ');
  return { kind: kind as CueKind, ...(n && { n: Number(n) }) };
}

/** All sections with their lengths, but that of the last one, as the first cue tells of them. */
export const timed = (track: readonly TrackSection[]): TimedSection[] => track.map(({ name, bars }, index) => (
  { ...named(name), index, ...(index < track.length - 1 && { ms: bars * BAR_MS }) }
));

/** The slides, counted from 1, at the start of each section, and when others came: "2 3@7.4" (in bars). */
export async function playTrack(
  t: TestContext, sheet: string, slides: Slide[], track: readonly TrackSection[],
  /** Another order than that of the track, as somebody taps the sections; a hub that starts only at one of them. */
  { played = [...track.keys()], joinAt = 0 }: { played?: number[]; joinAt?: number } = {},
): Promise<string[]> {
  const { sections } = parseChordPro(sheet);
  const { state, take, tick } = setup(t, async ({ section, song }) => section ? {
    showId: 'a',
    found: matchOf(sections, slides).pathsFor(section, song, track[section.index].words ?? null).paths,
  } : null);
  if (joinAt) state.screen = { showId: 'a', index: 0 };
  /** The plan at the start of a section: the next one, and the track from there on. */
  const plan = (at: number): PlannedSection[] => {
    let inMs = track[played[at]].bars * BAR_MS;
    return [...track.keys()].slice(played[at + 1] ?? track.length).map((index) => {
      const section = { ...named(track[index].name), index, inMs };
      inMs += track[index].bars * BAR_MS;
      return section;
    });
  };
  const onScreen = () => (state.screen?.showId === 'a' ? String(state.screen.index + 1) : '-');
  const shown: string[] = [];
  for (const [at, index] of played.entries()) {
    if (at < joinAt) continue;
    const [next, ...ahead] = plan(at);
    await take(cue(at + 1, {
      ...(at === 0 && { start: true as const }), now: { ...named(track[index].name), index },
      ...(next && { next, ahead }),
    }));
    const list = [onScreen()];
    for (let ms = STEP_MS; ms <= track[index].bars * BAR_MS; ms += STEP_MS) {
      const before = onScreen();
      await tick(STEP_MS);
      const isNext = ms >= track[index].bars * BAR_MS - LEAD_MS;
      if (!isNext && onScreen() !== before) list.push(`${onScreen()}@${((ms + LEAD_MS) / BAR_MS).toFixed(1)}`);
    }
    shown.push(list.join(' '));
  }
  return shown;
}
