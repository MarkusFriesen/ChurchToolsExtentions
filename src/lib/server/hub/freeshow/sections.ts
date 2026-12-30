// What is sung in a section of a chord sheet. The import (showText.ts) and the search for slides (match.ts) must agree
// on it. Pure functions.

import type { SongLine, SongSection } from '@/lib/chordpro/parse';
import { lettersOf } from './text';

/** The words of a line, without chords; null for a line that is not sung. */
export const wordsIn = (line: SongLine): string | null =>
  (line.type === 'lyrics' ? line.segments.map((s) => s.text).join('') : null);

const isSung = ({ lines }: SongSection) => lines.some((line) => lettersOf(wordsIn(line) ?? '').plain !== '');

/**
 * Whether a section only goes on with the one above: an empty line ends a section in many files, and what follows has
 * no heading. A sheet without any headings has a section for each block, though.
 */
export function goesOn(sheet: readonly SongSection[], at: number): boolean {
  const { label, kind, recall } = sheet[at];
  if (at === 0 || label || kind !== 'other' || recall || !isSung(sheet[at])) return false;
  const above = sheet[at - 1];
  return above.label ? !above.recall && isSung(above) : goesOn(sheet, at - 1);
}

/** The section with those that go on with it. */
export function wholeSection(sheet: readonly SongSection[], at: number): SongSection[] {
  let end = at + 1;
  while (end < sheet.length && goesOn(sheet, end)) end++;
  return sheet.slice(at, end);
}
