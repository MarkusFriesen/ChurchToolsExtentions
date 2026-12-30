// Divides the words of a section into slides that fit the screen. Pure functions.

import { partition } from './partition';
import type { Slide } from './show';

/** More rows do not fit the screen in a size that can be read from the back. */
export const MAX_ROWS = 4;

/**
 * The slides of a section. It comes in blocks, as empty lines divide it in the sheet, and each line of a block as its
 * rows on the screen (breakLine.ts), which stay together. As few slides as possible; then as equal as possible in rows;
 * then those that start where the sheet has an empty line; then as equal as possible in letters.
 */
export function splitSlides(blocks: readonly (readonly Slide[])[]): Slide[] {
  const lines = blocks.flatMap((block) => block.flatMap((rows, i) => (
    // one that fills more than a slide alone has to be divided
    (rows.length > MAX_ROWS ? rows.map((row) => [row]) : [rows]).map((part) => ({ rows: part, first: i === 0 }))
  )));
  const rowsOf = (from: number, to: number) => lines.slice(from, to).flatMap(({ rows }) => rows);
  const cost = (from: number, to: number) => {
    const rows = rowsOf(from, to);
    if (rows.length > MAX_ROWS) return Infinity;
    return rows.length ** 2 * 1000 + (lines[from].first ? 0 : 1) + rows.join('').length ** 2 / 1_000_000;
  };
  for (let slides = 1; slides <= lines.length; slides++) {
    const ends = partition(lines.length, slides, cost);
    if (ends) return ends.map((end, i) => rowsOf(ends[i - 1] ?? 0, end));
  }
  return [[]];
}
