// What a chord sheet says to the band only, mostly in brackets: "(Zu Chorus 1a)", or the last sung word once more above
// the chords of an interlude, "[Bb](Word.) [Eb]", so that they know where the chord falls. Pure functions.

import { nameOfSection } from '@/lib/chordpro/sectionNames';
import type { SongSection } from '@/lib/chordpro/parse';
import { lettersOf } from './text';

/** The end of a word: "Tag" is a part of the song, "Tage" is not. */
const END = '(?![a-zäöüß])';
const SUNG_PART = `(?:(?:pre|post)-?)?(?:chorus|refrain|verse?|strophe|bridge|ending|schluss|coda|instrumental)${END}`
  + `|(?:intro|outro|interlude|turnaround|(?:vor|nach|zwischen)spiel)${END}`;
const PART = `(?:${SUNG_PART}|tag${END})`;
/** Only where it is clear that a part is meant: "z. Ch.". */
const SHORT = `(?:ch|vs?|br|instr|schl)${END}`;
/** Latin or Cyrillic x. */
const TIMES = '\\d+\\s*[xх×]|[xх×]\\s*\\d+';
const AGAIN = 'wiederholen|wiederholung|wdh|repeat';
/** What a bracket with nothing else in it tells the band to do. */
const INSTRUCTION = new RegExp(`^(?:(?:${[
  TIMES, '\\d+\\s*mal', '(?:zwei|drei)mal', '\\d+\\.(?:\\s*mal)?',
  AGAIN, `(?:${AGAIN})\\.?\\s+(?:nach|am|vor|beim)${END}.*`,
  '(?:beim\\s+)?letzte[ns]\\s+mal', 'beim\\s+\\d+\\.?\\s*(?:mal|[xх×])',
  '(?:1st|2nd|3rd|last)\\s+(?:time|ending)',
  'a\\s*cap+ell?a', 'n\\.?\\s?c', 'capo\\s*\\d+', 'tacet', 'pause', 'langsamer', `akkorde${END}.*`,
  '(?:nur|only|ohne|without)\\s+(?:band|drums|schlagzeug|klavier|piano|gitarre|guitar|bass)',
  `(?:(?:letzte[nrs]?|so\\s+wie)\\s+)?${PART}\\s*\\d*[a-z]?`,
  `(?:(?:zu|zum|zur|(?:back\\s+)?to)\\s+|z(?:\\.\\s*|\\s+))(?:${PART}|${SHORT}).*`,
  // not "vor dem Tag", which can be sung
  `(?:nach|vor)\\s+(?:de[rm]\\s+)?(?:${SUNG_PART}).*`,
].join('|')})(?:[\\s.,;:/+&-]+|$))+$`, 'i');

export const isInstruction = (note: string): boolean => INSTRUCTION.test(note.trim());

const COUNT = new RegExp(`(?<![\\p{L}\\p{N}])(?:${TIMES}|\\d+\\s*mal)(?!\\p{L})`, 'iu');

/** How often something is sung, as the band is told: "2x", "x3", "wdh."; 1 if it is not about that. */
export function timesIn(note: string): number {
  const count = COUNT.exec(note);
  if (/dreimal/i.test(note)) return 3;
  if (!count) return new RegExp(`${AGAIN}|zweimal`, 'i').test(note) ? 2 : 1;
  const times = Number(/\d+/.exec(count[0])?.[0]);
  return times > 0 && times < 10 ? times : 1;
}

/** A note is about another part, "(Chorus wdh.)", or only about one time that this one comes, "beim letzten Mal". */
const ELSEWHERE = new RegExp(
  `(?<![a-zäöüß])(?:${PART}|(?:z|zu|zum|zur|to|nach|vor|am|beim|letzte[ns]|last)${END})`, 'i',
);
/** How often a note says to sing what it stands behind. */
export const timesHere = (note: string): number =>
  (isInstruction(note) && !ELSEWHERE.test(note) ? timesIn(note) : 1);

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
