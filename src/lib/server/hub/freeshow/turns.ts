// A section with several slides: when the click turns from one to the next. The click knows only when sections start,
// so each slide gets as much of the time as it has of the letters. Pure functions; times are in ms on the clock of the
// caller.

import type { CueSection, StreamedCue } from '@/lib/pageCue';

/** From the first click of a section to that of the next one; null: not known. */
export interface Span { index: number; from: number | null; to: number | null }

/** The section that sounds and the next one. */
export interface Spans { now: Span | null; next: Span | null }

/** A cue may say a little early that a section sounds. */
const EARLY_MS = 500;

/**
 * A section of the click track. `index`: its place there; `ms`: how long it is, if that is known. `atLeast`: it can be
 * longer, as it sounded already when the first cue came.
 */
export interface TimedSection extends CueSection { index: number; ms?: number; atLeast?: true }

/**
 * The sections of the song after a further cue, in their order. The first length counts, as the first cue has all of
 * them at one tempo: a jump that waits makes the section that sounds shorter, but not what is sung in it.
 */
export function lengthsOf(cue: StreamedCue, before: readonly TimedSection[]): readonly TimedSection[] {
  const { seq, now, next, ahead = [] } = cue;
  // How long a section has sounded is not said. With the first cue of a run it mostly starts, but a phone that was
  // offline for a moment starts a run in the middle of one: a plan that has all of it knows better.
  const isFirst = now && seq === 1;
  const starts = [...(isFirst ? [{ ...now, inMs: 0 }] : []), ...(next ? [next, ...ahead] : [])];
  const known = new Map(before.map((section) => [section.index, section]));
  let changed = false;
  for (const [i, { inMs, ...section }] of starts.entries()) {
    const ms = i + 1 < starts.length ? starts[i + 1].inMs - inMs : undefined;
    const old = known.get(section.index);
    if (old && (ms === undefined || (old.ms !== undefined && !(old.atLeast && ms > old.ms)))) continue;
    const atLeast = isFirst && i === 0;
    known.set(section.index, { ...section, ...(ms !== undefined && { ms, ...(atLeast && { atLeast }) }) });
    changed = true;
  }
  // the same object as long as nothing is new, for what is kept about it (matchCache.ts)
  return changed ? [...known.values()].sort((a, b) => a.index - b.index) : before;
}

/** What a slide without letters counts, about a line. */
const EMPTY_SLIDE = 25;

/** When the section that sounds has started. `before`: what the last cue of the run said; null: this is the first. */
function startOf(index: number, cue: StreamedCue, before: Spans | null, at: number): number | null {
  const planned = before?.next?.index === index ? before.next.from : null;
  // also when that cue got lost, or when the same section starts again
  if (planned !== null && at >= planned - EARLY_MS) return planned;
  if (before?.now?.index === index) return before.now.from;
  // a hub that starts in the middle of a song cannot know
  return before || cue.start ? at : null;
}

/** The spans after a cue that has arrived at `at`. */
export function spansOf(cue: StreamedCue, before: Spans | null, at: number): Spans {
  const { now, next, ahead } = cue;
  const nextAt = next ? at + next.inMs : null;
  return {
    now: now ? { index: now.index, from: startOf(now.index, cue, before, at), to: nextAt } : null,
    next: next ? { index: next.index, from: nextAt, to: ahead?.length ? at + ahead[0].inMs : null } : null,
  };
}

/**
 * The next turn within a section whose slides have so many `letters`: to which slide, counted from 0, and in how many
 * ms (0: now). Null if there is none after slide `turned`, or if the length of the section is not known.
 */
export function nextTurn(
  { from, to }: Span, letters: readonly number[], turned: number, leadMs: number, at: number,
): { turn: number; inMs: number } | null {
  if (from === null || to === null || to <= from) return null;
  const upTo = (slide: number) => letters.slice(0, slide).reduce((sum, n) => sum + (n || EMPTY_SLIDE), 0);
  const slides = letters.length;
  const wait = (turn: number) => from + ((to - from) * upTo(turn)) / upTo(slides) - leadMs - at;
  // of those that are due only the last one
  for (let turn = slides - 1; turn > turned; turn--) if (wait(turn) <= 0) return { turn, inMs: 0 };
  const turn = turned + 1;
  return turn < slides ? { turn, inMs: wait(turn) } : null;
}
