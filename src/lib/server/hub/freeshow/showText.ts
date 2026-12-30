// Writes a chord sheet as the plain text from which FreeShow makes a show (its API action create_show): blocks between
// empty lines, each with its group in square brackets and then the words. Pure functions. FreeShow reads more out of
// such a text than words (chords, "x2", "key=value", notes after "---"), so what it would take for that goes. What is
// repeated is written out: somebody who turns the slides by hand sees them in the order in which they are sung.

import { HEADING, parseChordPro, type SongSection } from '@/lib/chordpro/parse';
import { nameOfSection } from '@/lib/chordpro/sectionNames';
import type { CueKind } from '@/lib/pageCue';
import { breakLine } from './breakLine';
import type { Slide } from './show';
import { MAX_ROWS, splitSlides } from './splitSlides';
import { sungSections, writtenOut, type Sung, type SungLine } from './sung';

/** FreeShow's own groups: it shows them in its language, with a color, and counts them (Verse 1, Verse 2). */
const GROUPS: Record<CueKind, string> = {
  verse: 'verse', prechorus: 'pre_chorus', chorus: 'chorus', bridge: 'bridge', tag: 'tag', intro: 'intro',
  interlude: 'break', instrumental: 'break', outro: 'outro', ending: 'outro',
};

/** What FreeShow does not take for words: "x2" (Latin or Cyrillic x). */
const TIMES = /^[xх]\d+$/iu;

export const clean = (text: string): string => text
  .replace(/[[\]{}<>=|‖]/g, ' ')
  .replace(/-{3,}/g, '–')
  .replace(/\s+/g, ' ')
  .trim();

/** What a row must not be alone: FreeShow would repeat the slide, or start a new one. */
const isRow = (text: string) => !TIMES.test(text) && !HEADING.test(text);

/** Lines in blocks, as empty lines divide them in the sheet, each line as its rows on the screen. */
function blocksOf(lines: readonly SungLine[]): Slide[][] {
  const blocks: Slide[][] = [];
  for (const line of lines) {
    const text = clean(line.text);
    // "Chorus:" within a section would start a new one
    const rows = breakLine(HEADING.test(text) ? text.replace(/:$/, '') : text, isRow);
    const block = blocks.at(-1);
    if (block && !line.first) block.push(rows);
    else blocks.push([rows]);
  }
  return blocks;
}

/**
 * The slides of a section. Where a repeat starts or ends there is a new one, and what is repeated comes again; only if
 * all of it fits on one slide it is there several times.
 */
function slidesOf(sung: Sung): Slide[] {
  const parts: { lines: SungLine[]; times: number }[] = [];
  for (const lines of writtenOut(sung)) {
    const last = parts.at(-1);
    if (last?.lines.length === lines.length && last.lines[0] === lines[0]) last.times++;
    else parts.push({ lines, times: 1 });
  }
  const slides = parts.flatMap(({ lines, times }) => {
    const blocks = blocksOf(lines);
    if (blocks.flat(2).length * times <= MAX_ROWS) return splitSlides(Array(times).fill(blocks.flat()));
    return Array<Slide[]>(times).fill(splitSlides(blocks)).flat();
  });
  return slides.length ? slides : [[]];
}

/**
 * The first line of a further slide of a section, which has no heading: FreeShow would take "Word:" or the name of a
 * group for one, and repeat the slide for "x2".
 */
function withoutHeading([first, ...others]: Slide): Slide {
  const text = first.replace(/\s*[xх]\d+$/iu, '').replace(/[\s:]+$/, '');
  return [HEADING.test(text) ? `${text}.` : text, ...others];
}

/** The group of a slide; `before`: that of the section above, which goes on if a new one has no heading. */
function groupOf(section: SongSection, words: Slide, before: string | null): string {
  const name = nameOfSection({ ...section, recall: false });
  if (name) return GROUPS[name.kind];
  if (!words.length) return 'break';
  const label = clean(section.label.replace(/[^\p{L}\p{N} -]+/gu, ' ').replace(/\s[xх]\d+/giu, ''));
  // FreeShow would take a very short one for a chord
  return label.length > 3 ? label : before ?? 'verse';
}

/** `sections`: the slides of each section; `slides`: the same in one row. */
export interface ShowText { text: string; sections: Slide[][]; slides: Slide[] }

/**
 * The slides of each section of the sheet, in its order, and an empty one for a section without words. Null if there
 * are no words at all. Slides without a heading belong to the group of the one above, also a repeat: FreeShow makes
 * them its children, and would count another verse otherwise.
 */
export function showTextOf(title: string, chordPro: string): ShowText | null {
  const { meta, sections } = parseChordPro(chordPro);
  const divided: Slide[][] = [];
  const blocks: string[] = [];
  let group: string | null = null;
  for (const [at, sung] of sungSections(sections).entries()) {
    if (!sung) continue;
    const [first, ...others] = slidesOf(sung);
    const further = others.map(withoutHeading);
    const own = groupOf(sections[at], first, group);
    group = first.length ? own : null;
    divided.push([first, ...further]);
    blocks.push(...[[`[${own}]`, ...first], ...further].map((lines) => lines.join('\n')));
  }
  const slides = divided.flat();
  if (!slides.some((words) => words.length)) return null;
  // always there: FreeShow looks for "key: value" in the first block, and would find it in the words otherwise
  const about = [
    ['Title', title], ['Artist', meta.artists.join(', ')], ['Copyright', meta.copyright], ['CCLI', meta.ccli],
  ].flatMap(([key, value]) => (clean(value) ? [`${key}: ${clean(value)}`] : []));
  return { text: [about.join('\n'), ...blocks].join('\n\n'), sections: divided, slides };
}
