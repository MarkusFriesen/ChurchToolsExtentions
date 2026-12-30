// What a chord sheet says to the band only, mostly in brackets: "(Zu Chorus 1a)", or the last sung word once more above
// the chords of an interlude, "[Bb](Word.) [Eb]", so that they know where the chord falls. Pure functions.

import { nameOfSection } from '@/lib/chordpro/sectionNames';
import type { SongSection } from '@/lib/chordpro/parse';
import { lettersOf } from './text';

const PART = '(?:(?:pre|post)-?)?(?:chorus|refrain|vers|verse|strophe|bridge|tag|intro|outro|ending|schluss|coda'
  + '|instrumental|interlude|zwischenspiel)';
/** Latin or Cyrillic x. */
const TIMES = '\\d+\\s*[xх×]|[xх×]\\s*\\d+';
const AGAIN = 'wiederholen|wiederholung|wdh|repeat';
/** What a bracket with nothing else in it tells the band to do. */
const INSTRUCTION = new RegExp(
  `^(?:(?:${TIMES}|\\d+\\s*mal|${AGAIN}|\\d+\\.(?:\\s*mal)?|a\\s*cappella|n\\.?\\s?c|capo\\s*\\d+|tacet`
  + '|(?:beim\\s+)?letztes\\s+mal|last\\s+time'
  + '|(?:nur|only|ohne|without)\\s+(?:band|drums|schlagzeug|klavier|piano|gitarre|guitar|bass)'
  + `|${PART}\\s*\\d*[a-z]?|(?:zu|zum|zur|to|z\\.)\\s+${PART}.*)(?:[\\s.,;:/+&-]+|$))+$`, 'i',
);

export const isInstruction = (note: string): boolean => INSTRUCTION.test(note.trim());

const COUNT = new RegExp(`(?<![\\p{L}\\p{N}])(?:${TIMES}|\\d+\\s*mal)(?!\\p{L})`, 'iu');

/** How often something is sung, as the band is told: "2x", "x3", "wdh."; 1 if it is not about that. */
export function timesIn(note: string): number {
  const count = COUNT.exec(note);
  if (!count) return new RegExp(AGAIN, 'i').test(note) ? 2 : 1;
  const times = Number(/\d+/.exec(count[0])?.[0]);
  return times > 0 && times < 10 ? times : 1;
}

/** "x2" or ": x2" at the end of a line, without brackets. */
export const BARE_COUNT = new RegExp(`(?::\\s*)?(?<![\\p{L}\\p{N}])(${TIMES})[\\s.]*$`, 'iu');

const BAND_ONLY = new Set<string | undefined>(['intro', 'interlude', 'instrumental', 'outro', 'ending']);
/** An interlude or the like: whatever stands in brackets there is for the band. */
export const isForBand = (section: SongSection): boolean =>
  BAND_ONLY.has(nameOfSection({ ...section, recall: false })?.kind);

/** What is sung as an echo, wherever it stands. */
const ECHO = /^(hall?elu[jy]ah?|alleluja|hosi?anna|amen|jesus|herr|heilig|o+h*|a+h*|ja+|yeah|hey|whoa+h?|na|la)+$/;
/** Dots or a hyphen in front: the rest of something. */
const DOTS = /^\s*(?:…|\.\.)/;
const REST = /^\s*(?:[-–—…]|\.\.)/;

/** Where a bracket stands; all texts as their letters. */
export interface Place {
  /** All that is sung before, and the last line of it. */
  before: string;
  line: string;
  /** What may come next. */
  after: readonly string[];
  /** Nothing else is on the line; nothing more is sung in the section. */
  alone: boolean;
  last: boolean;
}

/**
 * Whether a text in brackets only quotes what is sung next to it: the end of what was sung before, or the start of what
 * comes next. An echo is sung: "du bist gut (du bist gut)", or a whole line once more.
 */
export function isQuote(text: string, { before, line, after, alone, last }: Place): boolean {
  const { plain } = lettersOf(text);
  if (!plain) return true;
  if (ECHO.test(plain)) return false;
  if (after.some((next) => next.startsWith(plain))) return true;
  if (!before.endsWith(plain) || plain === line) return false;
  return REST.test(text) || alone || (last && !/\S\s+\S/.test(text));
}

/** The same without brackets: "...the end" on a line of its own, for another last chord. */
export function isRest(line: string, before: string): boolean {
  const { plain } = lettersOf(line);
  return DOTS.test(line) && plain !== '' && before.endsWith(plain);
}
