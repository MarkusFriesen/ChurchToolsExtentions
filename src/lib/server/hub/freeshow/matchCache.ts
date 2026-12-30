// Keeps what was found out about a chord sheet and a show: every cue asks for it, and the hub page every few seconds.
// The slides are the same object until FreeShow has others (client.ts), the sections until the text is another one;
// when either is gone, so is what was kept.

import type { PlayedSection } from '@/lib/pageCue';
import { parseChordPro, type SongSection } from '@/lib/chordpro/parse';
import { findPaths, sharedSections, type Found } from './match';
import { readByLength } from './readings';
import type { Slide } from './show';
import type { TimedSection } from './turns';

export interface Sheet { title: string; sections: SongSection[] }

const MAX_SHEETS = 300;
const sheets = new Map<string, Sheet>();

/** A parsed chord sheet. */
export function sheetOf(text: string): Sheet {
  let sheet = sheets.get(text);
  if (!sheet) {
    const { meta, sections } = parseChordPro(text);
    sheet = { title: meta.title, sections };
    if (sheets.size >= MAX_SHEETS) sheets.clear();
    sheets.set(text, sheet);
  }
  return sheet;
}

export interface Match {
  /** See sharedSections. */
  shared: number;
  /** See findPaths (match.ts). */
  pathsFor: (section: PlayedSection, song?: readonly TimedSection[], own?: string | null) => Found;
}

const NO_SONG: readonly TimedSection[] = [];

const matches = new WeakMap<Slide[], WeakMap<SongSection[], Match>>();

/** How the slides of a show fit a chord sheet. */
export function matchOf(sheet: SongSection[], slides: Slide[]): Match {
  const bySheet = matches.get(slides) ?? new WeakMap<SongSection[], Match>();
  matches.set(slides, bySheet);
  let match = bySheet.get(sheet);
  if (!match) {
    /** By the song, as far as a run has told of it. */
    const songs = new WeakMap<readonly TimedSection[], { read: Map<number, string[]>; found: Map<string, Found> }>();
    match = {
      shared: sharedSections(sheet, slides),
      pathsFor: (section, song = NO_SONG, own = null) => {
        const { read, found } = songs.get(song) ?? { read: readByLength(song, sheet), found: new Map<string, Found>() };
        songs.set(song, { read, found });
        const key = JSON.stringify([section.index, section.kind, section.n, own]);
        const known = found.get(key) ?? findPaths(section, own, read.get(section.index) ?? [], sheet, slides);
        found.set(key, known);
        return known;
      },
    };
    bySheet.set(sheet, match);
  }
  return match;
}
