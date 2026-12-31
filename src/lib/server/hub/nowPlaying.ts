// The song that plays now, for the hub page (GET /api/hub/now-playing): what sounds, what comes next and when, so that
// the person at the computer sees that the click arrives, and whether pages and slides have to be turned by hand. It
// gets only the cues that count (publishCue), and follows them as the devices do (clickPlan.ts).

import type { StreamedCue } from '@/lib/pageCue';
import type { NowPlaying } from '@/lib/liveTypes';
import { isByHand, NO_CLICK, takeCue, type ClickRun } from '@/lib/client/clickPlan';
import { findSong } from '@/lib/client/liveSync/positions';
import { readSnapshot } from './snapshots';

type Listener = (song: NowPlaying | null) => void;
/** The title of the song of a cue; null if the event does not have it. */
type TitleOf = (eventId: number, cue: StreamedCue) => Promise<string | null>;

/** The click says every few seconds when the next section starts; the page hears of it only if it differs by more. */
const SAME_TIME_MS = 250;

const samePlace = (a: NowPlaying, b: NowPlaying) =>
  a.play === b.play && a.byHand === b.byHand && a.now?.index === b.now?.index && a.next?.index === b.next?.index;

export class NowPlayingWatch {
  private run: ClickRun = NO_CLICK;
  /** The title for the run named `play`; null: the event does not have the song. Undefined until it is known. */
  private title: { play: string; text?: string | null } = { play: '' };
  /** When the section that sounds, or the count-in, began. */
  private since = 0;
  /** What the page has heard, and when the next section starts by that. */
  private told: { song: NowPlaying | null; nextAt: number | null } = { song: null, nextAt: null };
  private readonly listeners = new Set<Listener>();

  private readonly titleOf: TitleOf;
  private readonly clock: () => number;

  constructor(titleOf: TitleOf, clock = () => performance.now()) {
    this.titleOf = titleOf;
    this.clock = clock;
  }

  /** The song that plays now, with its times as of now. */
  get song(): NowPlaying | null {
    const { run, title } = this;
    if (!run.song || !title.text) return null;
    const at = this.clock();
    const [next] = run.turns;
    return {
      play: run.play,
      title: title.text,
      byHand: isByHand(run),
      now: run.now,
      next: next?.section ?? null,
      sinceMs: Math.round(at - this.since),
      untilMs: next ? Math.max(0, Math.round(next.at - at)) : null,
    };
  }

  /** Takes a cue; returns at once and never throws. */
  take(eventId: number, cue: StreamedCue): void {
    const at = this.clock();
    const { run: before } = this;
    const run = takeCue(before, cue, at, at);
    if (!run) return;
    this.run = run;
    if (run.play !== before.play || run.now?.index !== before.now?.index) this.since = at;
    if (run.song && run.play !== this.title.play) this.findTitle(eventId, cue);
    this.tell();
  }

  /** `listener` hears of every change. Returns the function that ends it. */
  listen(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private findTitle(eventId: number, cue: StreamedCue): void {
    const title: typeof this.title = { play: cue.play };
    this.title = title;
    this.titleOf(eventId, cue).then((text) => {
      title.text = text;
      this.tell();
    }, () => { title.text = null; });
  }

  private tell(): void {
    // until the title is there, the song before stays
    if (this.run.song && this.title.text === undefined) return;
    const { song, told } = this;
    const nextAt = this.run.turns[0]?.at ?? null;
    const sameTime = nextAt === told.nextAt
      || (nextAt !== null && told.nextAt !== null && Math.abs(nextAt - told.nextAt) < SAME_TIME_MS);
    if (song && told.song ? samePlace(song, told.song) && sameTime : song === told.song) return;
    this.told = { song, nextAt };
    this.listeners.forEach((listener) => listener(song));
  }
}

async function titleIn(eventId: number, cue: StreamedCue): Promise<string | null> {
  const songs = (await readSnapshot(eventId))?.setlist.songs ?? [];
  return songs[findSong(songs, cue)]?.title ?? null;
}

// on globalThis: routes and pages are separate bundles
const store = globalThis as typeof globalThis & { __hubNowPlaying?: NowPlayingWatch };
export const nowPlaying: NowPlayingWatch = (store.__hubNowPlaying ??= new NowPlayingWatch(titleIn));
