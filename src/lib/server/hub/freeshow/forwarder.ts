// Turns the click cues into slides: what is due when, one request to FreeShow after the other. When a newer section is
// due while FreeShow is asked for an older one, the older one is dropped. Knows FreeShow only by `Slides`.

import { isRunning } from '@/lib/clickRuns';
import type { PlayedSection, StreamedCue } from '@/lib/pageCue';
import { silentAfter } from '../../cueLead';
import { aim, type Projector, type Screen, type Target } from './projector';
import type { Stretch } from './path';
import { nextStep, NO_RUN, type Run } from './schedule';
import { lengthsOf, nextTurn, spansOf, type Spans, type TimedSection } from './turns';

/** So long before a slide is due its show is read again if it may have changed; FreeShow answers within a second. */
const PREPARE_MS = 2000;

export interface Job {
  eventId: number;
  cue: StreamedCue;
  /** Missing: the song has no sections, and its first slide is to be shown. */
  section?: PlayedSection;
  /** All sections of the song that the run has told of so far. */
  song: readonly TimedSection[];
  /** The song starts with it. */
  opens: boolean;
  /** Not the first slide of the section but this one, counted from 0; the first one is on the screen. */
  turn?: number;
  /** FreeShow did not answer the first time. */
  again?: true;
}

/** The section on the screen: its slides, and the last one that was due. */
interface Place { job: Job; showId: string; stretch: Stretch; turned: number }

export interface Slides {
  /** The slides for a section, or the first one; null if there is no show for the song. */
  find: (job: Job) => Promise<Target | null>;
  screen: () => Promise<Screen>;
  select: (showId: string, index: number) => Promise<void>;
  /** Shows the operator the whole show in FreeShow's window; the output stays as it is. */
  open: (showId: string) => Promise<void>;
  failed: (err: unknown) => void;
  /** A steady clock in ms. */
  now: () => number;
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
  /** The start of a song without sections: no further section would try again if FreeShow does not answer. */
  private first: Job | null = null;
  private spans: Spans | null = null;
  private song: readonly TimedSection[] = [];
  private place: Place | null = null;
  private turnTimer: ReturnType<typeof setTimeout> | undefined;
  private leadMs = 0;
  /** Until then the click plays, if it does not say anything more. */
  private heardUntil = 0;

  private readonly slides: Slides;

  constructor(slides: Slides) { this.slides = slides; }

  /** Takes a cue; returns at once and never throws. */
  take(eventId: number, cue: StreamedCue, leadMs: number): void {
    const before = this.run;
    const step = nextStep(before, cue, leadMs);
    if (!step) return;
    this.run = step.run;
    if (step.keep) return;
    this.heardUntil = this.slides.now() + silentAfter(cue);
    this.timers.forEach(clearTimeout);
    this.timers = [];
    clearTimeout(this.turnTimer);
    this.leadMs = leadMs;
    const newRun = step.run.play !== before.play;
    if (step.stop || newRun) this.wanted = this.current = this.first = null;
    if (newRun) {
      this.spans = this.place = null;
      this.song = [];
    }
    if (step.stop) return;
    this.song = lengthsOf(cue, this.song);
    const { song } = this;
    this.spans = spansOf(cue, this.spans, this.slides.now());
    // Only its first cue lets a run take the projector. If this is not the first one, that one was lost; but right
    // after a start of the hub, the song may have been playing for long, and the projector may show something else.
    if (newRun) this.projector = { state: cue.start || before.play ? 'opening' : 'following' };
    const { show, later } = step;
    if (step.first) this.want(this.first = { eventId, cue, song, opens: true });
    else if (this.first && this.projector.state === 'opening' && !this.working) this.want({ ...this.first, again: true });
    if (show) this.want({ eventId, cue, song, ...show });
    this.planTurn();
    if (!later) return;
    const job: Job = { eventId, cue, song, section: later.section, opens: later.opens };
    if (later.inMs > PREPARE_MS) {
      this.timers.push(setTimeout(() => { this.slides.find(job).catch(() => undefined); }, later.inMs - PREPARE_MS));
    }
    this.timers.push(setTimeout(() => {
      this.run = { ...this.run, shown: later.section.index };
      this.want(job);
    }, later.inMs));
  }

  /** Whether a click runs, and has not fallen silent. */
  get plays(): boolean {
    return isRunning(this.run) && this.slides.now() < this.heardUntil;
  }

  /** Plans the next slide of the section on the screen, if it has several and its length is known. */
  private planTurn(): void {
    clearTimeout(this.turnTimer);
    const { place, spans, run } = this;
    if (!place || !spans) return;
    const span = run.shown === spans.next?.index ? spans.next : spans.now;
    if (!span || span.index !== place.job.section?.index) return;
    const due = nextTurn(span, place.stretch.letters, place.turned, this.leadMs, this.slides.now());
    if (!due) return;
    this.turnTimer = setTimeout(() => {
      place.turned = due.turn;
      this.want({ ...place.job, turn: due.turn });
      this.planTurn();
    }, due.inMs);
  }

  private want(job: Job): void {
    // another section: the slides of the last one are off
    if (job.turn === undefined) this.place = null;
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
        await (job.turn === undefined ? this.show(job) : this.turn(job.turn, job));
      } catch (err) {
        if (!job.again) this.slides.failed(err);
      }
    }
    this.current = null;
    this.working = false;
  }

  private async show(job: Job): Promise<void> {
    const { projector } = this;
    if (projector.state === 'released') return;
    const target = await this.slides.find(job);
    if (!target?.found.length && projector.state !== 'opening') return;
    const { projector: after, select, stretch } = aim(projector, await this.slides.screen(), target, job.opens);
    // the click has stopped, or another song has started, while FreeShow was asked
    if (this.current !== job) return;
    if (select !== null && target) {
      if (this.wanted) return; // the click has gone on
      await this.slides.select(target.showId, select);
    }
    if (this.projector === projector) this.projector = after;
    // once per song, also if it starts with a section without a slide; the slide does not wait for it
    if (target && projector.state === 'opening') this.slides.open(target.showId).catch(() => undefined);
    if (!target || !stretch || !job.section || this.current !== job || this.wanted) return;
    this.place = { job, showId: target.showId, stretch, turned: 0 };
    this.planTurn();
  }

  /**
   * Turns to a further slide of the section on the screen. Who has turned ahead by hand, or to another section of the
   * song, keeps that slide until a later one is due. Back it goes only for a repeat that the show has once.
   */
  private async turn(turn: number, job: Job): Promise<void> {
    const { place } = this;
    if (!place) return;
    const screen = await this.slides.screen();
    if (this.current !== job || this.wanted) return;
    if (screen?.showId !== place.showId) {
      this.projector = { state: 'released' };
      this.place = null;
      return;
    }
    const { slides } = place.stretch;
    const next = slides[turn];
    if (screen.index !== next && slides.slice(0, turn).includes(screen.index)) {
      await this.slides.select(place.showId, next);
    }
  }
}
