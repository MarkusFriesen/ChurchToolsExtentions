// What version 1.0 of the import has written on the slides of each section, letters only: marks, notes for the band and
// a repeated part just once. By that a show is known as the import's own, and gets the slides of today (newSlides.ts).

import type { SongSection } from '@/lib/chordpro/parse';
import { goesOn, wholeSection } from './sections';
import { textOf } from './sung';
import { lettersOf } from './text';

/** All it left out, but not in the first line of a section. */
const PART = 'chorus|refrain|vers|verse|strophe|bridge|tag|intro|outro|ending|schluss';
const REMARK = new RegExp(
  `\\((?:wiederholen|wiederholung|wdh\\.?|repeat|\\d+\\s*x|x\\s*\\d+|(?:zu|zum|zur|to|z\\.)\\s+(?:${PART})[^)]*)\\)`, 'gi',
);
const NO_WORDS = /^\s*([xх]\d+|https?:\/\/\S+)\s*$/iu;

/** The letters of a row or line. "x2" at its end FreeShow takes for a repeat, so it can be there or not. */
export const lettersOn = (row: string): string => lettersOf(row.replace(/\s*[xх]\d+\s*$/iu, '')).plain;

/** By section, as in the plan of showText.ts: none for one that goes on with the one above. */
export function earlierWords(sheet: readonly SongSection[]): string[] {
  let chorus = '';
  return [...sheet.keys()].filter((at) => !goesOn(sheet, at)).map((at) => {
    let words = '';
    for (const line of wholeSection(sheet, at).flatMap(({ lines }) => lines)) {
      const text = line.type === 'lyrics' ? textOf(line.segments) : '';
      const kept = words ? text.replace(REMARK, ' ') : text;
      if (!NO_WORDS.test(kept)) words += lettersOn(kept);
    }
    if (sheet[at].recall) return chorus;
    if (sheet[at].kind === 'chorus') chorus = words;
    return words;
  });
}
