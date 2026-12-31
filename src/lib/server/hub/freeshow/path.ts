// The way of a section through the slides of a show: which ones, in which order, for the words that are sung. A part
// that is repeated may be there twice, or once; then the way goes back to it. Pure functions.

import type { Slide } from './show';
import { formFor, lettersOf } from './text';

/** Slides of a show, in the order in which a section goes through them, with the letters sung on each. */
export interface Stretch { slides: readonly number[]; letters: readonly number[] }

/**
 * What a way costs, in letters. One that is sung but not on the slide, or the other way round, is 1. A leap has to be
 * dearer than a word that the click track has and the chord sheet has not, or the other way round.
 */
const LEAP = 10;
/** To start below the first row of a slide. */
const LOWER_ROW = 3;
/** More than this share of the letters must not be wrong: it is another text. */
const MAX_WRONG = 0.2;
/** Fewer letters of a longer text on a slide are a coincidence. */
const MIN_ON_SLIDE = 4;

/** Where a row starts among all letters of the show, and what it costs to start there. */
interface Start { at: number; cost: number }

/** All letters of the show in a row, with the slide of each one. */
function layOut(slides: readonly Slide[], form: 'plain' | 'bare') {
  let text = '';
  const slideAt: number[] = [];
  const starts: Start[] = [];
  for (const [i, slide] of slides.entries()) {
    let cost = 0;
    for (const row of slide.map((line) => lettersOf(line)[form]).filter(Boolean)) {
      starts.push({ at: text.length, cost });
      text += row;
      slideAt.push(...Array<number>(row.length).fill(i));
      cost = LOWER_ROW;
    }
  }
  return { text, slideAt, starts };
}

const [ON, OFF_SLIDE, NOT_SUNG, LEAPS] = [0, 1, 2, 3];

/**
 * All ways through the show on which these words are sung, by their first slide; several if the show has them more than
 * once, none if it does not have them. Small differences do not matter, as the words may come from the click track:
 * they cost the same wherever the show has the same text. A way that costs only a letter more has other words, those of
 * the verse with "Du" for "Er".
 */
export function pathsFor(words: string, slides: readonly Slide[]): Stretch[] {
  const sungLetters = lettersOf(words);
  const form = formFor(sungLetters, lettersOf(slides.flat().join(' ')));
  const sung = sungLetters[form];
  const { text, slideAt, starts } = layOut(slides, form);
  if (!sung || !text) return [];
  const width = text.length + 1;

  // from the end of the words to their start: what the rest costs from each letter of the show, and what to do there
  let rest = new Int32Array(width);
  const steps = new Uint8Array(sung.length * width);
  const leaps = new Int32Array(sung.length);
  for (let i = sung.length - 1; i >= 0; i--) {
    const costs = new Int32Array(width);
    for (let at = text.length; at >= 0; at--) {
      let [cost, step] = [rest[at] + 1, OFF_SLIDE];
      if (at < text.length) {
        const on = rest[at + 1] + (text[at] === sung[i] ? 0 : 1);
        if (on <= cost) [cost, step] = [on, ON];
        if (costs[at + 1] + 1 < cost) [cost, step] = [costs[at + 1] + 1, NOT_SUNG];
      }
      costs[at] = cost;
      steps[i * width + at] = step;
    }
    const costFrom = ({ at, cost }: Start) => costs[at] + cost;
    const to = starts.reduce((best, start) => (costFrom(start) < costFrom(best) ? start : best));
    const leap = costFrom(to) + LEAP;
    leaps[i] = to.at;
    for (let at = 0; at < width; at++) {
      if (leap >= costs[at]) continue;
      costs[at] = leap;
      steps[i * width + at] = LEAPS;
    }
    rest = costs;
  }

  const possible = starts.filter(({ at }) => rest[at] <= sung.length * MAX_WRONG);
  const total = ({ at, cost }: Start) => rest[at] + cost;
  const best = Math.min(...possible.map(total));

  const walk = (from: number): Stretch => {
    const way: { slide: number; letters: number }[] = [];
    for (let i = 0, at = from; i < sung.length;) {
      const step = steps[i * width + at];
      if (step === LEAPS) at = leaps[i];
      else if (step === NOT_SUNG) at++;
      else {
        const slide = step === ON ? slideAt[at] : way.at(-1)?.slide ?? slideAt[from];
        if (way.at(-1)?.slide !== slide) way.push({ slide, letters: 0 });
        way[way.length - 1].letters++;
        i++;
        if (step === ON) at++;
      }
    }
    const enough = way.filter(({ letters }) => letters >= Math.min(MIN_ON_SLIDE, sung.length));
    return { slides: enough.map(({ slide }) => slide), letters: enough.map(({ letters }) => letters) };
  };
  const ways = possible.filter((start) => total(start) === best).map(({ at }) => walk(at));
  return ways.filter(({ slides: way }, i) => way.length && ways.findIndex((w) => w.slides[0] === way[0]) === i);
}
