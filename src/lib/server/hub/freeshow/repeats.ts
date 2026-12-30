// The order in which the lines of a section are sung, by the repeat marks of the chord sheet. Pure functions.

/** Lines `from` to `to` (not included) are sung `times` times; the last time only until `last`, if there is one. */
export interface Repeat { from: number; to: number; times: number; last?: number }

/** An ending: "(1.)" or "(2.)". `at`: the lines before it; `behind`: it stands behind its line, or in front of it. */
export interface Ending { n: number; at: number; behind?: boolean }

/**
 * Turns a first and a second ending into a repeat: up to the first one, then the same without it, then the second one.
 * On lines of their own they are in front of the endings, or behind them if nothing comes after the last one. Null if
 * there are none.
 */
export function endingRepeat(
  endings: readonly Ending[], repeats: readonly Repeat[], lines: number,
): Required<Repeat> | null {
  const first = endings.find(({ n }) => n === 1);
  const second = endings.find(({ n, at }) => n === 2 && first && at > first.at);
  if (!first || !second) return null;
  const behind = second.behind ?? second.at === lines;
  const to = behind ? first.at : second.at;
  const last = behind ? 2 * first.at - second.at : first.at;
  const from = repeats.find((r) => r.to === to)?.from ?? 0;
  return last > from && last < to ? { from, to, last, times: 2 } : null;
}

/** A piece of the song between two borders of repeats, as its lines. */
export interface Piece { from: number; to: number }

/** The pieces of a section with so many lines, in the order in which they are sung. */
export function piecesOf(lines: number, repeats: readonly Repeat[]): Piece[] {
  const borders = [...new Set([0, lines, ...repeats.flatMap(({ from, to, last }) => [from, to, last ?? to])])]
    .sort((a, b) => a - b);
  // the outer ones first; one that crosses another does not count
  const nested = [...repeats].sort((a, b) => b.to - b.from - (a.to - a.from));
  const play = (from: number, to: number, inside: readonly Repeat[]): Piece[] => {
    const pieces: Piece[] = [];
    for (let at = from; at < to;) {
      const repeat = inside.find((r) => r.from === at && r.to <= to);
      if (repeat) {
        const rest = inside.slice(inside.indexOf(repeat) + 1);
        for (let time = 1; time <= repeat.times; time++) {
          pieces.push(...play(at, (time === repeat.times && repeat.last) || repeat.to, rest));
        }
        at = repeat.to;
      } else {
        const end = borders[borders.indexOf(at) + 1];
        pieces.push({ from: at, to: end });
        at = end;
      }
    }
    return pieces;
  };
  return play(0, lines, nested);
}
