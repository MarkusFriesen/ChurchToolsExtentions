// Turns the click cues into slides: what is due when, one request to FreeShow after the other. When a newer section is
// due while FreeShow is asked for an older one, the older one is dropped. Knows FreeShow only by `Slides`.

import type { CueSection, StreamedCue } from '@/lib/liveTypes';
import { aim, type Projector, type Screen, type Target } from './projector';
import { nextStep, NO_RUN, type Run } from './schedule';

/** So long before a slide is due its show is read again if it may have changed; FreeShow answers within a second. */
const PREPARE_MS = 2000;

export interface Job {
  eventId: number;
  cue: StreamedCue;
  section: CueSection;
  /** The song starts with it. */
  opens: boolean;
}

export interface Slides {
  /** The slides for a section; null if there are none. */
  find: (job: Job) => Promise<Target | null>;
  screen: () => Promise<Screen>;
  select: (showId: string, index: number) => Promise<void>;
  failed: (err: unknown) => void;
}

export class Forwarder {
  private run: Run = NO_RUN;
  private projector: Projector = { state: 'following' };
  private timers: ReturnType<typeof setTimeout>[] = [];
  /** The section to show next; a newer one takes its place. */
  private wanted: Job | null = null;
  /** The section FreeShow is asked for now; null once it is not to be shown any more. */
  private current: Job | null = null;
  private working = false;

  private readonly slides: Slides;

  constructor(slides: Slides) { this.slides = slides; }

  /** Takes a cue; returns at once and never throws. */
  take(eventId: number, cue: StreamedCue, leadMs: number): void {
    const before = this.run;
    const step = nextStep(before, cue, leadMs);
    if (!step) return;
    this.run = step.run;
    if (step.keep) return;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    const newRun = step.run.play !== before.play;
    if (step.stop || newRun) this.wanted = this.current = null;
    if (step.stop) return;
    // Only its first cue lets a run take the projector. If this is not the first one, that one was lost; but right
    // after a start of the hub, the song may have been playing for long, and the projector may show something else.
    if (newRun) this.projector = { state: cue.start || before.play ? 'opening' : 'following' };
    const { show, later } = step;
    if (show) this.want({ eventId, cue, ...show });
    if (!later) return;
    const job: Job = { eventId, cue, section: later.section, opens: later.opens };
    if (later.inMs > PREPARE_MS) {
      this.timers.push(setTimeout(() => { this.slides.find(job).catch(() => undefined); }, later.inMs - PREPARE_MS));
    }
    this.timers.push(setTimeout(() => {
      this.run = { ...this.run, shown: later.index };
      this.want(job);
    }, later.inMs));
  }

  private want(job: Job): void {
    this.wanted = job;
    void this.work();
  }

  private async work(): Promise<void> {
    if (this.working) return;
    this.working = true;
    while (this.wanted) {
      const job = this.wanted;
      this.wanted = null;
      this.current = job;
      try {
        await this.show(job);
      } catch (err) {
        this.slides.failed(err);
      }
    }
    this.current = null;
    this.working = false;
  }

  private async show(job: Job): Promise<void> {
    const { projector } = this;
    if (projector.state === 'released') return;
    const target = await this.slides.find(job);
    if (!target && projector.state !== 'opening') return;
    const { projector: after, select } = aim(projector, await this.slides.screen(), target, job.opens);
    // the click has stopped, or another song has started, while FreeShow was asked
    if (this.current !== job) return;
    if (select !== null && target) {
      if (this.wanted) return; // the click has gone on
      await this.slides.select(target.showId, select);
    }
    if (this.projector === projector) this.projector = after;
  }
}
