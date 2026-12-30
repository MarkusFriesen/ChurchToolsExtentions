// A song without sections in its click track: nothing turns its pages and slides. The hub page tells the person at the
// computer while such a song plays (GET /api/hub/by-hand). It gets only the cues that count (publishCue).

import { startsByHand, type StreamedCue } from '@/lib/pageCue';
import type { ByHandSong } from '@/lib/liveTypes';
import { findSong } from '@/lib/client/liveSync/positions';
import { readSnapshot } from './snapshots';

type Listener = (song: ByHandSong | null) => void;
/** The title of the song of a cue; null if the event does not have it. */
type TitleOf = (eventId: number, cue: StreamedCue) => Promise<string | null>;

interface Run {
  play: string;
  /** Null until it is known. */
  title: string | null;
  /** False while the click has fallen silent. */
  plays: boolean;
}

export class ByHandWatch {
  private run: Run | null = null;
  private told: ByHandSong | null = null;
  private readonly listeners = new Set<Listener>();

  private readonly titleOf: TitleOf;

  constructor(titleOf: TitleOf) { this.titleOf = titleOf; }

  /** The song that plays now and has to be turned by hand. */
  get song(): ByHandSong | null { return this.told; }

  /** Takes a cue; returns at once and never throws. */
  take(eventId: number, cue: StreamedCue): void {
    const { run } = this;
    if (cue.play !== run?.play) {
      if (cue.stop) return; // the end of a run that does not lead
      this.run = startsByHand(cue) ? this.begin(eventId, cue) : null;
    } else if (cue.stop && !cue.lost) {
      this.run = null;
    } else {
      run.plays = !cue.stop;
    }
    this.tell();
  }

  /** `listener` hears of every change. Returns the function that ends it. */
  listen(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private begin(eventId: number, cue: StreamedCue): Run {
    const run: Run = { play: cue.play, title: null, plays: true };
    this.titleOf(eventId, cue).then((title) => {
      run.title = title;
      this.tell();
    }, () => undefined);
    return run;
  }

  private tell(): void {
    const { run } = this;
    const song = run?.plays && run.title !== null ? { play: run.play, title: run.title } : null;
    if (song?.play === this.told?.play) return;
    this.told = song;
    this.listeners.forEach((listener) => listener(song));
  }
}

async function titleIn(eventId: number, cue: StreamedCue): Promise<string | null> {
  const songs = (await readSnapshot(eventId))?.setlist.songs ?? [];
  return songs[findSong(songs, cue)]?.title ?? null;
}

// on globalThis: routes and pages are separate bundles
const store = globalThis as typeof globalThis & { __hubByHand?: ByHandWatch };
export const byHand: ByHandWatch = (store.__hubByHand ??= new ByHandWatch(titleIn));
