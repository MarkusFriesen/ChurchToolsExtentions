// What earlier versions of the import have written on the slides of each section, letters only: marks, notes for the
// band and a repeated part just once. By that a show is known as the import's own, and gets the slides of today
// (newSlides.ts).

import type { SongSection } from '@/lib/chordpro/parse';
import { goesOn } from './sections';
import { hasMarks, textOf } from './sung';
import { lettersOf } from './text';

/** All it left out, but not in the first line of a section. */
const PART = 'chorus|refrain|vers|verse|strophe|bridge|tag|intro|outro|ending|schluss';
const REMARK = new RegExp(
  '\\((?:wiederholen|wiederholung|wdh\\.?|repeat|\\d+\\s*x|x\\s*\\d+'
  + `|(?:zu|zum|zur|to|z\\.)\\s+(?:${PART})[^)]*)\\)`, 'gi',
);
const NO_WORDS = /^\s*([xх]\d+|https?:\/\/\S+)\s*$/iu;

/** The letters of a row or line. "x2" at its end FreeShow takes for a repeat, so it can be there or not. */
export const lettersOn = (row: string): string => lettersOf(row.replace(/\s*[xх]\d+\s*$/iu, '')).plain;

/**
 * A group of the show, as the letters on its slides. `goesOn`: today it belongs to the one before; `marked`: it had
 * repeat marks, which no show of today has.
 */
export interface EarlierGroup { words: string; goesOn: boolean; marked: boolean }

/**
 * The groups of a show, as version 1.0 has made them, and as the first shows were, where a block without a heading was
 * a group of its own.
 */
export function earlierGroups(sheet: readonly SongSection[]): EarlierGroup[][] {
  return [true, false].map((joined) => {
    const groups: EarlierGroup[] = [];
    let chorus: EarlierGroup | undefined;
    for (const [at, { kind, lines, recall }] of sheet.entries()) {
      const further = goesOn(sheet, at);
      if (!further || !joined) {
        groups.push({ words: '', marked: false, ...(recall && chorus), goesOn: further });
      }
      const group = groups[groups.length - 1];
      for (const line of lines) {
        const text = line.type === 'lyrics' ? textOf(line.segments) : '';
        const kept = group.words ? text.replace(REMARK, ' ') : text;
        if (NO_WORDS.test(kept)) continue;
        group.words += lettersOn(kept);
        group.marked ||= lettersOn(kept) !== '' && hasMarks(kept);
      }
      if (kind === 'chorus') chorus = group;
    }
    return groups;
  });
}
