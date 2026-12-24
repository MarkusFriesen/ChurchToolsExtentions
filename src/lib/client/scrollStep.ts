// How far one step of the footswitch scrolls a song.

import { STOP_MARGIN } from "@/lib/client/liveSync/pages";

export const scrollBehavior = (): ScrollBehavior =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

/**
 * Where a song scrolls on with one footswitch step, or null at its end (start).
 *
 * Forward, the first section that does not fit on the screen completely moves to the top, so a verse or chorus is
 * never split across two screens if it fits on one. A section taller than the screen is moved on line by line
 * the same way. Backward, the screen before is shown so that it ends with the section above the current top.
 */
export function nextScrollTop(slot: HTMLElement, dir: 1 | -1): number | null {
  const top = slot.scrollTop;
  const height = slot.clientHeight;
  const max = slot.scrollHeight - height;
  if (dir > 0 ? top >= max - 2 : top <= 2) return null;

  const base = slot.getBoundingClientRect().top - top;
  const pos = (el: Element) => {
    const r = el.getBoundingClientRect();
    return { top: r.top - base, bottom: r.bottom - base };
  };
  const blocks = [...slot.querySelectorAll("[data-block]")];
  const stops = (els: Element[]) => els.map(pos);

  if (dir > 0) {
    const bottom = top + height;
    // the first block cut off at the bottom; if it already starts at the top (taller than the screen), its first
    // line that is cut off
    const cut = (items: { top: number; bottom: number }[]) =>
      items.find((b) => b.bottom > bottom + 1 && b.top > top + STOP_MARGIN + 1);
    const blockStops = stops(blocks);
    let stop = cut(blockStops);
    if (!stop) {
      const open = blocks.find(
        (_, k) => blockStops[k].top <= top + STOP_MARGIN + 1 && blockStops[k].bottom > bottom + 1,
      );
      if (open) stop = cut(stops([...open.children]));
    }
    const target = stop ? stop.top - STOP_MARGIN : top + height * 0.85;
    return Math.min(max, Math.max(target, top + 1));
  }

  // backward: the earliest stop from which the screen still reaches down to the current top
  const earliest = top - height + STOP_MARGIN;
  const fits = (items: { top: number }[]) =>
    items.map((b) => b.top - STOP_MARGIN).filter((t) => t >= earliest && t < top - 1);
  const blockFits = fits(stops(blocks));
  let target = blockFits.length ? Math.min(...blockFits) : null;
  if (target === null) {
    const lineFits = fits(stops(blocks.flatMap((b) => [...b.children])));
    target = lineFits.length ? Math.min(...lineFits) : top - height * 0.85;
  }
  return Math.max(0, target);
}
