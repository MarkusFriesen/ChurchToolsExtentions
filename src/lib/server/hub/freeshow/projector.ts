// Whether a run of the click may change the slide: the song takes the projector when it starts, but whoever puts
// something else there afterwards, or clears it, is left alone until the next song starts. Pure functions.

import { pickSlide } from './match';
import type { Stretch } from './path';

/** The slide on the screen; null: none. */
export type Screen = { showId: string; index: number } | null;

/** The show of a song and its slides that can stand for a section; none if it does not have it. */
export interface Target { showId: string; found: readonly Stretch[] }

export type Projector =
  /** The song starts: it takes the projector, whatever is there. Stays so while FreeShow does not answer. */
  | { state: 'opening' }
  /** It has started, but with a section that has no slide: the first one that has takes what was there then. */
  | { state: 'waiting'; before: string | null }
  /** Its show is on the screen. */
  | { state: 'following' }
  /** Somebody has put something else on the screen. */
  | { state: 'released' };

/**
 * What to do for a section that is due. `select`: index of the slide to show; null: none, or it is there already.
 * `stretch`: the slides of the section, of which the first one is on the screen then.
 * `opens`: the song starts with this section, wherever its slides were left before.
 */
export function aim(
  projector: Projector, screen: Screen, target: Target | null, opens: boolean,
): { projector: Projector; select: number | null; stretch?: Stretch } {
  const onScreen = screen?.showId ?? null;
  if (projector.state === 'released') return { projector, select: null };
  if (!target?.found.length) {
    return { projector: projector.state === 'opening' ? { state: 'waiting', before: onScreen } : projector, select: null };
  }
  const allowed = onScreen === target.showId || projector.state === 'opening'
    || (projector.state === 'waiting' && onScreen === projector.before);
  if (!allowed) return { projector: { state: 'released' }, select: null };
  const shown = screen && onScreen === target.showId ? screen.index : null;
  const index = pickSlide(target.found.map(({ slides }) => slides[0]), opens ? null : shown);
  const stretch = target.found.find(({ slides }) => slides[0] === index);
  return { projector: { state: 'following' }, select: index === shown ? null : index, stretch };
}
