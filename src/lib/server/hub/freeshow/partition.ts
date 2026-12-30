// Divides a list into groups of neighbors. A pure function.

/**
 * The best way to divide `length` items into `groups` groups: the index after the last item of each. The costs of the
 * groups are added up, and Infinity stands for a group that must not be; null if there is no way without one.
 */
export function partition(
  length: number, groups: number, cost: (from: number, to: number) => number,
): number[] | null {
  /** The best way for the first `to` items, by `to`; one more group in each round. */
  let best: ({ cost: number; ends: number[] } | null)[] = [{ cost: 0, ends: [] }];
  for (let group = 1; group <= groups; group++) {
    const before = best;
    best = Array.from({ length: length + 1 }, (_, to) => {
      let found: { cost: number; ends: number[] } | null = null;
      // from the end: of two ways that are as good the one with more in the first group
      for (let from = to - 1; from >= group - 1; from--) {
        const start = before[from];
        const total = start ? start.cost + cost(from, to) : Infinity;
        if (start && total < (found?.cost ?? Infinity)) found = { cost: total, ends: [...start.ends, to] };
      }
      return found;
    });
  }
  return best[length]?.ends ?? null;
}
