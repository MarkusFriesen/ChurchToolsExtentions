// Reads FreeShow's answers. Pure functions; nothing of their shape is relied upon.

import { asArray, isObject, str, type Raw } from '../../raw';

export interface ShowName { id: string; name: string }

/** The lines of a slide, without chords. */
export type Slide = string[];

/** The answer to `get_shows`. */
export function readShowNames(data: unknown): ShowName[] {
  if (!isObject(data)) return [];
  return Object.entries(data).flatMap(([id, show]) => (isObject(show) ? [{ id, name: str(show.name) }] : []));
}

/** A project: what is planned for a service. `shows`: the ids of its items, in order. */
export interface Project { id: string; name: string; shows: string[] }

/** The answer to `get_projects`. */
export function readProjects(data: unknown): Project[] {
  if (!isObject(data)) return [];
  return Object.entries(data).flatMap(([id, project]) => (isObject(project) && project.deleted !== true
    ? [{ id, name: str(project.name), shows: asArray(project.shows).map((item) => str(item.id)) }]
    : []));
}

/** A ChordPro directive that FreeShow's import has left in the text, e.g. "{eov}". */
const DIRECTIVE = /^\s*\{.*\}\s*$/;

const linesOf = (slide: Raw): Slide =>
  asArray(slide.items)
    .flatMap((item) => asArray(item.lines))
    .map((line) => asArray(line.text).map((part) => str(part.value)).join(''))
    .filter((line) => !DIRECTIVE.test(line));

/**
 * The answer to `get_show`: the slides in the order in which FreeShow counts them. A slide can have more slides below
 * it (a long one that was split), which count, too; one in the layout that does not exist does not.
 */
export function readSlides(show: unknown): Slide[] {
  if (!isObject(show) || !isObject(show.slides) || !isObject(show.layouts) || !isObject(show.settings)) return [];
  const { slides } = show;
  const layout = show.layouts[str(show.settings.activeLayout)];
  return asArray(isObject(layout) ? layout.slides : null).flatMap(({ id }) => {
    const slide = slides[str(id)];
    if (!isObject(slide)) return [];
    const below = Array.isArray(slide.children) ? slide.children : [];
    return [slide, ...below.map((child) => slides[str(child)])].map((s) => (isObject(s) ? linesOf(s) : []));
  });
}
