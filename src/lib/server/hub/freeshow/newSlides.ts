// Gives a show that the import has made the slides it would make today, if they are others. Whatever somebody has added
// to it by hand would be lost with them, so a show that has anything the import does not write is left alone.

import { randomUUID } from 'node:crypto';
import { asArray, isObject, str, type Raw } from '../../raw';
import { lettersOn, type EarlierGroup } from './earlierGroups';
import type { Slide } from './show';
import { hasMarks } from './sung';
import { lettersOf } from './text';

const isNothing = (value: unknown): boolean =>
  !value || (typeof value === 'object' && Object.keys(value).length === 0);

/** Whether nothing but these is set. */
const hasOnly = (raw: Raw, ...keys: string[]) =>
  Object.entries(raw).every(([key, value]) => keys.includes(key) || isNothing(value));

const without = (raw: Raw, ...keys: string[]): Raw =>
  Object.fromEntries(Object.entries(raw).filter(([key]) => !keys.includes(key)));

const plain = (text: string) => lettersOf(text).plain;

/** The look of the text, the same on all slides: a text box, its line and the text in it, each without the words. */
interface Look { box: Raw; line: Raw; text: Raw }

interface Read { rows: Slide; looks: Look[] }

/** A slide; null if it has more on it than a box with words. */
function readSlide(slide: unknown): Read | null {
  if (!isObject(slide) || !hasOnly(slide, 'id', 'group', 'color', 'globalGroup', 'items', 'children')) return null;
  const items = asArray(slide.items);
  if (items.length > 1 || items.some(({ type }) => (type ?? 'text') !== 'text')) return null;
  const looks: Look[] = [];
  const rows = items.flatMap((item) => asArray(item.lines).map((line) => asArray(line.text).map((part) => {
    // FreeShow works out autoFontSize itself, for the words of each slide
    looks.push({ box: without(item, 'lines', 'autoFontSize'), line: without(line, 'text'), text: without(part, 'value') });
    return str(part.value);
  }).join('')));
  return { rows: rows.filter((row) => plain(row)), looks };
}

/** A section of the show: a slide in the layout with those below it. */
interface Section { id: string; parent: Raw; slides: Read[] }

/** The show as the import writes it; null if it is anything else. */
function readOwn(show: Raw): { layoutId: string; sections: Section[]; look: Look } | null {
  const { slides, layouts, settings } = show;
  if (!isObject(slides) || !isObject(layouts) || !isObject(settings)) return null;
  if (show.locked || !isNothing(show.reference) || !isNothing(show.media)) return null;
  const layoutId = str(settings.activeLayout);
  const layout = layouts[layoutId];
  if (Object.keys(layouts).length !== 1 || !isObject(layout) || !hasOnly(layout, 'id', 'name', 'slides')) return null;
  const sections: Section[] = [];
  const used = new Set<string>();
  for (const entry of asArray(layout.slides)) {
    const id = str(entry.id);
    const parent = slides[id];
    if (!isObject(parent) || !hasOnly(entry, 'id')) return null;
    const ids = [id, ...(Array.isArray(parent.children) ? parent.children.map((child) => str(child)) : [])];
    const read = ids.map((slideId) => readSlide(slides[slideId]));
    if (read.some((slide) => !slide)) return null;
    ids.forEach((slideId) => used.add(slideId));
    sections.push({ id, parent, slides: read.flatMap((slide) => slide ?? []) });
  }
  const looks = sections.flatMap((section) => section.slides.flatMap((slide) => slide.looks));
  const alike = new Set(looks.map((look) => JSON.stringify(look))).size === 1;
  // A slide that is not in the layout was taken out by hand. But of a section that the show has twice FreeShow's import
  // leaves the further slides, below no other one, until it loads the show again.
  const children = new Set(Object.values(slides).flatMap((slide) => (
    isObject(slide) && Array.isArray(slide.children) ? slide.children.map((child) => str(child)) : [])));
  const isLeftOver = ([id, slide]: [string, unknown]) => isObject(slide) && slide.group === null && !children.has(id);
  const whole = Object.entries(slides).every((entry) => used.has(entry[0]) || isLeftOver(entry));
  return alike && whole ? { layoutId, sections, look: looks[0] } : null;
}

const wordsOf = (slides: readonly Slide[]) => slides.flat().map(lettersOn).join('');
/** Without rows like "–", which readSlide leaves out. */
const rowsOf = (slides: readonly Slide[]) => JSON.stringify(slides.map((rows) => rows.map(plain).filter(Boolean)));

/**
 * The show with the slides of `planned`, the sections of the sheet as the import divides them (showText.ts). Null if
 * there is nothing to do: it has them already, or it is not the import's own, section by section with the same words,
 * those of today or all those of one `earlier` version. All but the slides stays, and so do the group, the color and
 * the look of the text.
 */
export function withNewSlides(
  show: unknown, planned: readonly Slide[][], earlier: readonly (readonly EarlierGroup[])[], now: number,
): Raw | null {
  const own = isObject(show) ? readOwn(show) : null;
  if (!isObject(show) || !own) return null;
  const { layoutId, look } = own;
  const before = own.sections.map((section) => section.slides.map(({ rows }) => rows));
  const words = before.map(wordsOf);
  const today = planned.map((slides) => ({ words: wordsOf(slides), goesOn: false, marked: false }));
  // Without its marks it is one of today from which somebody has deleted a repeat.
  const isSame = ({ words: wanted, marked }: EarlierGroup, i: number) =>
    wanted === words[i] && (!marked || before[i].flat().some(hasMarks));
  const version = [today, ...earlier].find((groups) => groups.length === words.length && groups.every(isSame));
  if (!version || JSON.stringify(before.map(rowsOf)) === JSON.stringify(planned.map(rowsOf))) return null;
  const sections = own.sections.filter((_, i) => !version[i].goesOn);

  const slides: Raw = {};
  const itemsOf = (rows: Slide) => (rows.length
    ? [{ ...look.box, lines: rows.map((value) => ({ ...look.line, text: [{ ...look.text, value }] })) }]
    : []);
  const newId = () => randomUUID().replaceAll('-', '').slice(0, 11);
  const made = new Map<string, string>();
  const order = sections.map(({ id: oldId, parent }, i) => {
    // FreeShow has a repeated section once, and several times in the layout
    const key = JSON.stringify([oldId, planned[i]]);
    const known = made.get(key);
    if (known) return { id: known };
    const id = oldId in slides ? newId() : oldId;
    made.set(key, id);
    const [first, ...others] = planned[i];
    const children = others.map((rows) => {
      const childId = newId();
      slides[childId] = { group: null, color: null, settings: {}, notes: '', items: itemsOf(rows) };
      return childId;
    });
    // only notes were on it: no verse, which FreeShow would count
    const isBreak = parent.globalGroup === 'verse' && !planned[i].flat().length && words[i] !== '';
    slides[id] = {
      ...without(parent, 'children', ...(isBreak ? ['globalGroup'] : [])),
      ...(isBreak && { group: 'break', color: null }),
      items: itemsOf(first),
      ...(children.length && { children }),
    };
    return { id };
  });
  const layouts = show.layouts as Raw;
  return {
    ...show,
    timestamps: { ...(isObject(show.timestamps) && show.timestamps), modified: now },
    slides,
    layouts: { [layoutId]: { ...(layouts[layoutId] as Raw), slides: order } },
  };
}
