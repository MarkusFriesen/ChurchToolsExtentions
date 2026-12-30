// Writes a chord sheet as the plain text from which FreeShow makes a show (its API action create_show): blocks between
// empty lines, each with its group in square brackets and then the words. Pure functions. FreeShow reads more out of
// such a text than words (chords, "x2", "key=value", notes after "---"), so what it would take for that goes.

import { HEADING, parseChordPro, type ChordSegment, type SongSection } from '@/lib/chordpro/parse';
import { nameOfSection } from '@/lib/chordpro/sectionNames';
import type { CueKind } from '@/lib/pageCue';
import { breakLine } from './breakLine';
import { goesOn, wholeSection } from './sections';
import type { Slide } from './show';
import { splitSlides } from './splitSlides';

/** FreeShow's own groups: it shows them in its language, with a color, and counts them (Verse 1, Verse 2). */
const GROUPS: Record<CueKind, string> = {
  verse: 'verse', prechorus: 'pre_chorus', chorus: 'chorus', bridge: 'bridge', tag: 'tag', intro: 'intro',
  interlude: 'break', instrumental: 'break', outro: 'outro', ending: 'outro',
};

/** For the musicians, not for the screen: "(WIEDERHOLEN)", "(2x)", "(Zu Chorus 1a)". */
const PART = 'chorus|refrain|vers|verse|strophe|bridge|tag|intro|outro|ending|schluss';
const REMARK = new RegExp(
  `\\((?:wiederholen|wiederholung|wdh\\.?|repeat|\\d+\\s*x|x\\s*\\d+|(?:zu|zum|zur|to|z\\.)\\s+(?:${PART})[^)]*)\\)`, 'gi',
);
/** Lines that FreeShow does not take for words: "x2" (Latin or Cyrillic x), and an address at the end of the text. */
const NO_WORDS = /^([xх]\d+|https?:\/\/\S+)$/iu;

const clean = (text: string) => text
  .replace(/[[\]{}<>=]/g, ' ')
  .replace(/-{3,}/g, '–')
  .replace(/\s+/g, ' ')
  .trim();

/** Stands for a chord while the text of a line is put together. */
const CHORD = '\0';

/**
 * The text of a line without its chords. A word that is only divided for a chord is whole again: "Herrlich - [B]keit".
 * Other hyphens and dashes stay.
 */
const textOf = (segments: readonly ChordSegment[]) => segments
  .map(({ chord, text }) => (chord === null ? '' : CHORD) + text)
  .join('')
  .replace(/(?<=\p{L})[\s\0]*-[\s\0]*(?=\p{Ll})/gu, (hyphen) => (hyphen.includes(CHORD) ? '' : hyphen))
  .replaceAll(CHORD, '');

/** What a row must not be alone: FreeShow would repeat the slide, or start a new one. */
const isRow = (text: string) => !NO_WORDS.test(text) && !HEADING.test(text);

/** The words of a section, in blocks as empty lines divide it, each line as its rows on the screen. */
function blocksOf(sections: readonly SongSection[]): Slide[][] {
  const blocks: Slide[][] = [];
  let words: Slide[] = [];
  for (const line of sections.flatMap(({ lines }) => [...lines, { type: 'empty' } as const])) {
    if (line.type === 'empty' && words.length) {
      blocks.push(words);
      words = [];
    }
    if (line.type !== 'lyrics') continue;
    const sung = textOf(line.segments);
    // a slide is found by its first words: those stay, whatever they are
    const text = clean(words.length || blocks.length ? sung.replace(REMARK, ' ') : sung);
    // "Chorus:" within a section would start a new one
    if (!/[\p{L}\p{N}]/u.test(text) || NO_WORDS.test(text)) continue;
    words.push(breakLine(HEADING.test(text) ? text.replace(/:$/, '') : text, isRow));
  }
  return blocks;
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
 * are no words at all. Slides without a heading belong to the group of the one above: FreeShow makes them its children.
 */
export function showTextOf(title: string, chordPro: string): ShowText | null {
  const { meta, sections } = parseChordPro(chordPro);
  const divided: Slide[][] = [];
  const blocks: string[] = [];
  let chorus: Slide[][] = [];
  let group: string | null = null;
  for (const [at, section] of sections.entries()) {
    if (goesOn(sections, at)) continue;
    // {chorus}: the words are further up
    const sung = section.recall ? chorus : blocksOf(wholeSection(sections, at));
    if (section.kind === 'chorus') chorus = sung;
    const [first, ...others] = splitSlides(sung);
    const further = others.map(withoutHeading);
    const own = groupOf(section, first, group);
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
