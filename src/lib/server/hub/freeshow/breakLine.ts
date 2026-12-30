// Breaks a long line of a chord sheet where the screen would do it, but at a better place. Pure functions.

import { partition } from './partition';

/** So many letters and spaces fit across the screen in FreeShow's normal size of letters. */
export const MAX_LETTERS = 30;

/** A break after one of these is worth rows of which one is up to 16 letters longer than the other. */
const PAUSE = /[,;:.!?…–)]$/;
const PAUSE_BONUS = 130;

/**
 * The rows of a line on the screen: as few as possible and about equally long, rather divided at a comma or the like.
 * `allowed`: whether a text may stand on a row of its own.
 */
export function breakLine(line: string, allowed: (row: string) => boolean = () => true): string[] {
  if (line.length <= MAX_LETTERS) return [line];
  const words = line.split(' ');
  const rowOf = (from: number, to: number) => words.slice(from, to).join(' ');
  const cost = (from: number, to: number) => {
    const row = rowOf(from, to);
    // a single word cannot be broken
    if ((row.length > MAX_LETTERS && to - from > 1) || !allowed(row)) return Infinity;
    return row.length ** 2 - (to < words.length && PAUSE.test(row) ? PAUSE_BONUS : 0);
  };
  for (let rows = Math.ceil(line.length / MAX_LETTERS); rows <= words.length; rows++) {
    const ends = partition(words.length, rows, cost);
    if (ends) return ends.map((end, i) => rowOf(ends[i - 1] ?? 0, end));
  }
  return [line];
}
