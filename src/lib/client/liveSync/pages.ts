// Turning pages together on screens of different sizes (Live sync). A song is the same list of lines on every
// device (the children of its data-block elements, see ChordSheet), however they wrap or are laid out. So devices tell
// each other what they see as the first and last line that is on their screen completely, and a page turn goes only
// as far as the device that sees the least can follow without missing a line.

import type { LiveSyncPosition, LiveSyncView } from "@/lib/liveTypes";

/** Room left above a section that is scrolled to the top. */
export const STOP_MARGIN = 8;

export type LineRange = Pick<LiveSyncView, "first" | "last" | "atStart" | "atEnd">;

/** Where a song is scrolled to: a line of it at the top of the screen, or its end. */
export type SongPlace = { line: number } | "end";

export interface SongLines {
  els: Element[];
  /** For each line: its section (index among the data-block elements) and its index in there. */
  at: { block: number; line: number }[];
  /** First line of each section. */
  starts: number[];
}

/** Top and bottom of an element, measured from the start of the song. */
export interface Extent { top: number; bottom: number }

/** Measures elements of a song as it is laid out now, wherever it is scrolled to. */
export function measureIn(slot: HTMLElement): (el: Element) => Extent {
  const base = slot.getBoundingClientRect().top - slot.scrollTop;
  return (el) => {
    const { top, bottom } = el.getBoundingClientRect();
    return { top: top - base, bottom: bottom - base };
  };
}

export function songLines(slot: HTMLElement): SongLines {
  const lines: SongLines = { els: [], at: [], starts: [] };
  slot.querySelectorAll("[data-block]").forEach((el, block) => {
    if (el.children.length) lines.starts.push(lines.els.length);
    [...el.children].forEach((child, line) => {
      lines.els.push(child);
      lines.at.push({ block, line });
    });
  });
  return lines;
}

/** What of a song is on the screen when it is scrolled to `top` (it need not be there yet). */
export function rangeAt(slot: HTMLElement, { els }: SongLines, top: number): LineRange {
  const height = slot.clientHeight;
  const extentOf = measureIn(slot);
  let first = -1;
  let last = -1;
  let cut = -1;
  els.forEach((el, i) => {
    const line = extentOf(el);
    if (cut < 0 && line.bottom > top + 1) cut = i;
    if (line.top < top - 1 || line.bottom > top + height + 1) return;
    if (first < 0) first = i;
    last = i;
  });
  // a single line taller than the screen
  if (first < 0) first = last = Math.max(0, cut);
  return {
    first,
    last,
    atStart: top <= 2 || first === 0,
    atEnd: top >= slot.scrollHeight - height - 2 || last >= els.length - 1,
  };
}

/** Scroll position that shows a place of a song, as far as this screen can scroll. */
export function placeTop(slot: HTMLElement, { els }: SongLines, place: SongPlace): number {
  const max = Math.max(0, slot.scrollHeight - slot.clientHeight);
  if (place === "end") return max;
  if (place.line <= 0) return 0;
  const el = els[place.line];
  if (!el) return max;
  return Math.max(0, Math.min(max, measureIn(slot)(el).top - STOP_MARGIN));
}

/** The line at the top of a song's screen: the last one that starts at or above it. */
export function lineAtTop(slot: HTMLElement, { els }: SongLines): number {
  if (slot.scrollTop <= 2) return 0;
  const edge = slot.getBoundingClientRect().top + STOP_MARGIN + 2;
  let line = 0;
  els.forEach((el, i) => { if (el.getBoundingClientRect().top <= edge) line = i; });
  return line;
}

/** The screen when nothing scrolls: the song, and the line at its top. */
export interface RestingScreen {
  song: number;
  line: number;
  /** Tells a new line at the top after a scroll from one after a resize. */
  size: string;
}

export const screenAt = (song: number, slot: HTMLElement): RestingScreen =>
  ({ song, line: lineAtTop(slot, songLines(slot)), size: `${slot.clientHeight}:${slot.scrollHeight}` });

/** A place as it is sent to the others: section and line, which older versions of the app understand as well. */
export function toWire({ at }: SongLines, place: SongPlace): Pick<LiveSyncPosition, "block" | "line" | "end"> {
  if (place === "end") return { block: at[at.length - 1]?.block ?? 0, line: 0, end: true };
  return at[place.line] ?? { block: 0, line: 0 };
}

export function fromWire({ at }: SongLines, pos: LiveSyncPosition): SongPlace {
  if (pos.end) return "end";
  if (pos.block <= 0 && !pos.line) return { line: 0 };
  const start = at.findIndex((l) => l.block === pos.block);
  if (start < 0) return "end";
  const exact = at.findIndex((l) => l.block === pos.block && l.line === (pos.line ?? 0));
  return { line: exact < 0 ? start : exact };
}

/** Names a place of the group, the same on every device. */
export const placeKey = (p: Pick<LiveSyncPosition, "position" | "songId" | "block" | "line" | "end">) =>
  `${p.position}:${p.songId}:${p.end ? "end" : `${p.block}:${p.line ?? 0}`}`;

/**
 * Where the group turns to within the song: the line that goes to the top of every screen, or null when all devices are
 * at the song's end (start) already, so the next (previous) song is due.
 *
 * Forward, that is the first section somebody does not see completely, or the first line of it that is cut off if the
 * section already fills their screen. Backward, it is as far back as the device with the fewest lines can show
 * without a gap to what it shows now.
 */
export function groupStep(ranges: LineRange[], { starts }: Pick<SongLines, "starts">, dir: 1 | -1): number | null {
  if (dir > 0) {
    const stops = ranges.filter((r) => !r.atEnd).map((r) => {
      const cut = Math.max(r.first, r.last) + 1;
      const start = starts.findLast((s) => s <= cut) ?? 0;
      return start > r.first ? start : cut;
    });
    return stops.length ? Math.min(...stops) : null;
  }
  const stops = ranges.filter((r) => !r.atStart).map((r) => {
    const earliest = Math.max(0, r.first - Math.max(1, r.last - r.first));
    return starts.find((s) => s >= earliest && s < r.first) ?? earliest;
  });
  return stops.length ? Math.max(...stops) : null;
}

/**
 * What a device probably sees once it has followed to a place, until it reports it itself. A quick second page
 * turn thus goes on from there, and a device that no longer answers does not hold up the group.
 */
export function expectedRange(before: LineRange, count: number, place: SongPlace): LineRange {
  const span = Math.max(0, before.last - before.first);
  const end = Math.max(0, count - 1);
  const first = Math.max(0, Math.min(place === "end" ? end : place.line, end - span));
  const last = Math.min(end, first + span);
  return { first, last, atStart: first === 0, atEnd: last >= end };
}

/** A limit of what everybody sees: the line it is at, and the devices it comes from. */
export interface ViewBound { line: number; names: string[] }

/** Where others see less of the song than this device: above `upper` and below `lower` somebody sees nothing. */
export function viewBounds(
  own: LineRange,
  others: { name: string; view: LineRange }[],
): { upper: ViewBound | null; lower: ViewBound | null } {
  const above = others.filter(({ view }) => !view.atStart && view.first > own.first);
  const below = others.filter(({ view }) => !view.atEnd && view.last < own.last);
  const upper = Math.max(...above.map((o) => o.view.first));
  const lower = Math.min(...below.map((o) => o.view.last));
  const names = (list: typeof others) => [...new Set(list.map((o) => o.name))];
  return {
    upper: above.length ? { line: upper, names: names(above.filter((o) => o.view.first === upper)) } : null,
    lower: below.length ? { line: lower, names: names(below.filter((o) => o.view.last === lower)) } : null,
  };
}
