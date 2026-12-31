// How much of a section of the chord sheet is sung in a section of the click, judged by how long that is. A sheet has
// verse 1 as "|: A :| B", and the band plays A, an interlude, and then A and B: the click has two verses 1, and only
// their lengths tell. Pure functions.

import type { SongSection } from '@/lib/chordpro/parse';
import { matchSection } from '@/lib/chordpro/sectionNames';
import { piecesOf, type Piece, type Repeat } from './repeats';
import { sungSections, type Sung } from './sung';
import { lettersOf } from './text';
import type { TimedSection } from './turns';

/**
 * A way to sing section `at` of the sheet. `follows`: it goes on after that line, where an earlier section of the click
 * has stopped; `stop`: after which line it stops itself, null for the end. `extra`: what it costs, as it is not the
 * plain way.
 */
interface Reading { at: number; text: string; size: number; follows: number | null; stop: number | null; extra: number }

// What the choice goes by, in the unit of misfit(): 0.1 are 10 % of the length of a section.
/** Anything but the plain way has to fit clearly better: a section can be a bar or two longer than its words. */
const NOT_PLAIN = 0.2;
/** And if it leaves out the end, or the start, as it goes on where an earlier section has stopped. */
const NOT_WHOLE = 0.1;
/** But after a first ending the second one is due. */
const DUE = -0.05;
/** The band plays no repeat in any verse, or in any chorus: that is their plain way then. */
const NO_REPEATS = 0.2;
/** Choruses may be slower than verses, but not for nothing: this share of the difference, once for all of them. */
const OTHER_PACE = 0.6;
/** A short and a long version of a section fit as well. */
const AS_GOOD = 0.1;
/** More repeats than this in a section are played all or not at all. */
const MAX_REPEATS = 3;

/** How long words take goes by their letters, but a short line is held longer. */
const LINE = 12;

const misfit = (ms: number, size: number, pace: number) => Math.abs(Math.log(ms / (size * pace)));

/** A second ending is something else than a repeat: it always comes. */
const isSign = ({ last }: Repeat) => last === undefined;
const without = (repeats: readonly Repeat[], isOut: (sign: number) => boolean): Repeat[] => {
  const signs = repeats.filter(isSign);
  return repeats.map((repeat) => (isSign(repeat) && isOut(signs.indexOf(repeat)) ? { ...repeat, times: 1 } : repeat));
};

/** All ways to sing a section. `once`: the plain one is that without repeats. */
function readingsOf(at: number, sung: Sung | null, once: boolean): Reading[] {
  const { lines, repeats } = sung ?? { lines: [], repeats: [] };
  const all = new Map<string, Reading>();
  const textOf = (pieces: readonly Piece[]) =>
    pieces.flatMap(({ from, to }) => lines.slice(from, to).map(({ text }) => text));
  const full = piecesOf(lines.length, repeats);
  const firstEnding = repeats.find((repeat) => !isSign(repeat))?.to;
  const plain = textOf(once ? piecesOf(lines.length, without(repeats, () => true)) : full).join('\n');
  const add = (pieces: readonly Piece[], start: number, follows: number | null) => {
    for (let end = start + 1; end <= pieces.length; end++) {
      const words = textOf(pieces.slice(start, end));
      const text = words.join('\n');
      const stop = end < pieces.length ? pieces[end - 1].to : null;
      const size = words.reduce((sum, line) => sum + LINE + lettersOf(line).plain.length, 0);
      const isWhole = stop === null && follows === null;
      const isDue = stop === null && follows !== null && follows === firstEnding;
      const extra = isDue ? DUE : text === plain && isWhole ? 0 : NOT_PLAIN + (isWhole ? 0 : NOT_WHOLE);
      const key = JSON.stringify([text, stop, follows]);
      if (!all.has(key)) all.set(key, { at, text, size, follows, stop, extra });
    }
  };
  // some repeats played once only
  const signs = repeats.filter(isSign).length;
  const choices = signs > MAX_REPEATS ? [0, -1] : Array.from({ length: 2 ** signs }, (_, some) => some);
  for (const some of choices) {
    add(piecesOf(lines.length, without(repeats, (sign) => (some & (1 << sign)) !== 0)), 0, null);
  }
  // what is left after a stop
  for (let start = 1; start < full.length; start++) add(full, start, full[start - 1].to);
  return [...all.values()];
}

/** A section of the click with all its readings: `once` as for readingsOf. */
interface Section { index: number; ms: number; readings: (once: boolean) => readonly Reading[] }
interface Way { cost: number; taken: readonly Reading[] }

/** The best way for the sections of one name, in their order, at a pace in ms per size. */
function bestWay(sections: readonly Section[], pace: number, once: boolean): Way {
  /** By where the last one has stopped. */
  let ways = new Map<string, Way>([['', { cost: 0, taken: [] }]]);
  for (const { ms, readings } of sections) {
    const longer = new Map<string, Way>();
    for (const [stopped, way] of ways) {
      for (const reading of readings(once)) {
        const { at, follows, stop } = reading;
        if (follows !== null && stopped !== `${at}:${follows}`) continue;
        // the same again is no other decision
        const extra = way.taken.some(({ text }) => text === reading.text) ? 0 : reading.extra;
        const cost = way.cost + extra + misfit(ms, reading.size, pace);
        const key = stop === null ? '' : `${at}:${stop}`;
        if (cost >= (longer.get(key)?.cost ?? Infinity) - 1e-9) continue;
        longer.set(key, { cost, taken: [...way.taken, reading] });
      }
    }
    ways = longer;
  }
  return [...ways.values()].reduce((a, b) => (b.cost < a.cost ? b : a));
}

/** What fits best for the sections of one name. */
interface Chosen extends Way { sections: readonly Section[]; pace: number; once: boolean }

/** The best ways for all sections, by their name: one pace for the song, unless a kind of section has its own. */
function chooseWays(names: ReadonlyMap<string, readonly Section[]>): Chosen[] {
  // at the best pace some section fits exactly, or nearly: in steps of 2 %, not to try too many
  const steps = [...names.values()].flat()
    .flatMap(({ ms, readings }) => readings(false).map(({ size }) => Math.round(Math.log(ms / size) * 50)));
  const paces = [...new Set(steps)].map((step) => Math.exp(step / 50));
  const kinds = [...Map.groupBy(names.keys(), (name) => name.split(':')[0]).values()].map((ofKind) => (
    [false, true].flatMap((once) => paces.map((pace) => {
      const ways = ofKind.map((name) => {
        const sections = names.get(name) ?? [];
        return { ...bestWay(sections, pace, once), sections, pace, once };
      });
      return { pace, ways, cost: ways.reduce((sum, way) => sum + way.cost, once ? NO_REPEATS : 0) };
    }))
  ));
  let best: { cost: number; ways: Chosen[] } = { cost: Infinity, ways: [] };
  for (const pace of paces) {
    const costOf = (way: { pace: number; cost: number }) => way.cost + OTHER_PACE * Math.abs(Math.log(way.pace / pace));
    const chosen = kinds.map((ways) => ways.reduce((a, b) => (costOf(b) < costOf(a) - 1e-9 ? b : a)));
    const cost = chosen.reduce((sum, way) => sum + costOf(way), 0);
    if (cost < best.cost - 1e-9) best = { cost, ways: chosen.flatMap(({ ways }) => ways) };
  }
  return best.ways;
}

/**
 * The words that are sung in each section of the click, by its place there; several texts if more than one section of
 * the sheet fits. Only sections with a choice are in it: the sheet has them with repeats, or in several versions. One
 * whose length is not known is not. The length says how much of a section is sung, not which one: of two choruses with
 * other words each is there, as much as fits of it.
 */
export function readByLength(song: readonly TimedSection[], sheet: readonly SongSection[]): Map<number, string[]> {
  const sung = sungSections(sheet);
  const sections = song.flatMap(({ index, ms, kind, n }) => {
    const found = matchSection({ kind, n }, sheet).filter((at) => sung[at]?.lines.length);
    if (!ms || !found.length) return [];
    const [all, none] = [false, true].map((once) => found.flatMap((at) => readingsOf(at, sung[at], once)));
    return [{ index, ms, name: `${kind}:${n ?? ''}`, readings: (once: boolean) => (once ? none : all) }];
  });
  const linesOf = (at: number) => lettersOf((sung[at]?.lines ?? []).map(({ text }) => text).join(' ')).plain;
  /** The same section, or a short and a long version of it. */
  const isVersion = (a: number, b: number) =>
    a === b || linesOf(a).startsWith(linesOf(b)) || linesOf(b).startsWith(linesOf(a));
  const texts = new Map<number, string[]>();
  for (const { sections: namesakes, taken, pace, once } of chooseWays(Map.groupBy(sections, ({ name }) => name))) {
    for (const [i, { index, ms, readings }] of namesakes.entries()) {
      if (new Set(readings(once).map(({ text }) => text)).size === 1) continue;
      const misfitOf = ({ size }: Reading) => misfit(ms, size, pace);
      const found: string[] = [];
      let left = readings(once);
      for (let best: Reading | undefined = taken[i]; best;) {
        const { at, extra, text } = best;
        const most = misfitOf(best) + AS_GOOD;
        const others = extra ? [] : left
          .filter((reading) => !reading.extra && isVersion(at, reading.at) && misfitOf(reading) <= most);
        found.push(text, ...others.map((reading) => reading.text));
        left = left.filter((reading) => reading.follows === null && !isVersion(at, reading.at));
        best = left.toSorted((a, b) => a.extra + misfitOf(a) - b.extra - misfitOf(b)).at(0);
      }
      texts.set(index, [...new Set(found)]);
    }
  }
  return texts;
}
