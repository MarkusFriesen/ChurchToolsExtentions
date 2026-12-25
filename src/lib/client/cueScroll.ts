// How a song scrolls when the click track reaches its next section (useClickCues): as little as possible, and not at
// all when the section is on the screen already.

import { STOP_MARGIN } from "@/lib/client/liveSync/pages";

/** Top and bottom of a section, measured from the start of the song. */
export interface Extent { top: number; bottom: number }

/** What of a song is on the screen: scrolled down by `top`, at most `max`. */
export interface Screen { top: number; height: number; max: number }

/** Room left below a section that is scrolled up onto the screen. */
const BOTTOM_MARGIN = 8;
/** A section that is cut off by no more than this counts as visible. */
const TOLERANCE = 2;

/** Where the screen has to be scrolled to for one section, or null when it is visible completely. */
function topFor({ top, bottom }: Extent, { top: at, height, max }: Screen): number | null {
  if (top >= at - TOLERANCE && bottom <= at + height + TOLERANCE) return null;
  let to: number;
  if (bottom - top > height) to = top - STOP_MARGIN; // taller than the screen: from its start
  else if (top < at) to = Math.max(top - STOP_MARGIN, bottom - height);
  else to = Math.min(bottom + BOTTOM_MARGIN - height, top);
  to = Math.max(0, Math.min(max, to));
  return Math.abs(to - at) <= TOLERANCE ? null : to;
}

/** The shortest way to one of the sections; null: one is visible already, or there is none. */
export function shortestScroll(sections: Extent[], screen: Screen): number | null {
  const tops = sections.map((s) => topFor(s, screen));
  if (!tops.length || tops.includes(null)) return null;
  const ways = (tops as number[]).sort((a, b) => Math.abs(a - screen.top) - Math.abs(b - screen.top));
  return ways[0];
}

/** Measures the given sections (indexes among the data-block elements) of a song. */
export function extentsOf(slot: HTMLElement, blocks: number[]): Extent[] {
  const base = slot.getBoundingClientRect().top - slot.scrollTop;
  const els = slot.querySelectorAll("[data-block]");
  return blocks.flatMap((k) => {
    const r = els[k]?.getBoundingClientRect();
    return r ? [{ top: r.top - base, bottom: r.bottom - base }] : [];
  });
}

const easeInOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2);

/**
 * Scrolls in exactly `ms`; the smooth scrolling of the browsers takes a different time in each. Returns the function
 * that stops it where it is. With reduced motion it jumps.
 */
export function animateScroll(slot: HTMLElement, to: number, ms: number, done: () => void): () => void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    slot.scrollTop = to;
    done();
    return () => { /* there already */ };
  }
  const from = slot.scrollTop;
  const start = performance.now();
  let frame = 0;
  const draw = (now: number) => {
    const x = Math.min(1, Math.max(0, (now - start) / ms));
    slot.scrollTop = from + (to - from) * easeInOut(x);
    if (x < 1) frame = requestAnimationFrame(draw);
    else done();
  };
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}
