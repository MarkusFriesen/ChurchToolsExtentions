// Keeps what was found out about a chord sheet and a show: every cue asks for it, and the hub page every few seconds.
// The slides are the same object until FreeShow has others (client.ts), the sections until the text is another one;
// when either is gone, so is what was kept.

import type { CueSection } from '@/lib/pageCue';
import { parseChordPro, type SongSection } from '@/lib/chordpro/parse';
import { sharedSections, slidesFor, type Stretch } from './match';
import type { Slide } from './show';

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
  /** See slidesFor (match.ts). */
  slidesFor: (cue: CueSection) => readonly Stretch[];
}

const matches = new WeakMap<Slide[], WeakMap<SongSection[], Match>>();

/** How the slides of a show fit a chord sheet. */
export function matchOf(sheet: SongSection[], slides: Slide[]): Match {
  const bySheet = matches.get(slides) ?? new WeakMap<SongSection[], Match>();
  matches.set(slides, bySheet);
  let match = bySheet.get(sheet);
  if (!match) {
    const found = new Map<string, readonly Stretch[]>();
    match = {
      shared: sharedSections(sheet, slides),
      slidesFor: (cue) => {
        const key = `${cue.kind}:${cue.n ?? ''}`;
        const known = found.get(key) ?? slidesFor(cue, sheet, slides);
        found.set(key, known);
        return known;
      },
    };
    bySheet.set(sheet, match);
  }
  return match;
}
