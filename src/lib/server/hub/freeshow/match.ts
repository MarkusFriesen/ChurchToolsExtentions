// Finds the slides of a FreeShow show that stand for a section of the click track. Pure functions. The names of the
// slides tell little (often all are "Verse"), so the way goes over the chord sheet: the section there (matchSection),
// then the slide with the same words.

import type { CueSection } from '@/lib/liveTypes';
import type { SongSection } from '@/lib/chordpro/parse';
import { matchSection } from '@/lib/chordpro/sectionNames';
import type { Slide } from './show';
import { commonStart, formFor, lettersOf, type Letters } from './text';

/** So many letters must be the same, unless the section has fewer: "Oh" at the start is not enough. */
const MIN_LETTERS = 8;

interface Words { all: Letters; firstLine: Letters }

/** What is sung in a section; null for an intro or the like. */
function wordsOf(section: SongSection): Words | null {
  const lines = section.lines.flatMap((l) => (l.type === 'lyrics' ? [l.segments.map((s) => s.text).join('')] : []));
  const firstLine = lines.map(lettersOf).find((l) => l.plain);
  return firstLine ? { all: lettersOf(lines.join(' ')), firstLine } : null;
}

const hasWords = (slide: Slide) => lettersOf(slide.join(' ')).plain !== '';

/** How well a slide fits: letters in common, line of the slide where they start, nothing else follows on the slide. */
interface Fit { length: number; line: number; whole: boolean }

const compare = (a: Fit, b: Fit) => a.length - b.length || b.line - a.line || Number(a.whole) - Number(b.whole);

function fitOf({ all, firstLine }: Words, slide: Slide): Fit | null {
  let best: Fit | null = null;
  for (let line = 0; line < slide.length; line++) {
    const rest = lettersOf(slide.slice(line).join(' '));
    const form = formFor(all, rest);
    const length = commonStart(all[form], rest[form]);
    const whole = length === rest[form].length;
    const enough = Math.min(all[form].length, Math.max(MIN_LETTERS, firstLine[form].length));
    // FreeShow may have broken the first line in two
    if (!length || (length < enough && !(line === 0 && whole && length >= MIN_LETTERS))) continue;
    const fit = { length, line, whole };
    if (!best || compare(fit, best) > 0) best = fit;
  }
  return best;
}

/** The slides that start with the section's words. Verses may begin alike: those with the most in common count. */
function slidesWith(words: Words, slides: readonly Slide[]): number[] {
  const fits = slides.flatMap((slide, at) => {
    const fit = fitOf(words, slide);
    return fit ? [{ at, fit }] : [];
  });
  return fits.filter(({ fit }) => fits.every((other) => compare(fit, other.fit) >= 0)).map(({ at }) => at);
}

/** The slides (their indexes, in order) that a section of the click can mean; none if the show does not have it. */
export function slidesFor(cue: CueSection, sheet: readonly SongSection[], slides: readonly Slide[]): number[] {
  const wanted = matchSection(cue, sheet);
  const byWords = wanted.flatMap((at) => {
    const words = wordsOf(sheet[at]);
    return words ? slidesWith(words, slides) : [];
  });
  if (byWords.length) return [...new Set(byWords)].sort((a, b) => a - b);
  // Without words by its place, e.g. an instrumental; only if the show has a slide for each section, or the places say
  // nothing. A section whose words are on no slide has none: the show has other parts, or in another order.
  if (sheet.length !== slides.length) return [];
  return wanted.filter((at) => wordsOf(sheet[at]) === null && !hasWords(slides[at]));
}

/** Of several slides the next one after the slide on the screen, else the first. */
export const pickSlide = (found: readonly number[], shown: number | null): number | null =>
  found.find((at) => shown !== null && at > shown) ?? found[0] ?? null;

/** How many sections of the sheet the show has the words of; 0: another song of the same name. */
export const sharedSections = (sheet: readonly SongSection[], slides: readonly Slide[]): number =>
  sheet.map(wordsOf).filter((words) => words && slidesWith(words, slides).length).length;
