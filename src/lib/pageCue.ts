// Checks a page cue from ClickTrack before the devices get it: only the known fields, each within its limits.

import {
  CUE_KINDS, MAX_CUE_AHEAD, type CueSection, type LiveCue, type PlannedSection, type PlayedSection,
} from '@/lib/liveTypes';

type Raw = Record<string, unknown>;

const PLAY_ID = /^[a-z0-9-]{1,40}$/;
/** As many as ClickTrack sends. */
const MAX_SECTIONS = 200;
/** Longest time until a section starts. */
const MAX_AHEAD_MS = 24 * 60 * 60 * 1000;

const invalid = () => new Error('Invalid cue');

function int(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw invalid();
  return value;
}

function parseSection(raw: unknown): CueSection {
  const { kind, n } = (typeof raw === 'object' && raw !== null ? raw : {}) as Raw;
  const known = CUE_KINDS.find((k) => k === kind);
  if (!known) throw invalid();
  return n === undefined ? { kind: known } : { kind: known, n: int(n, 1, 99) };
}

const parsePlayed = (raw: unknown): PlayedSection => ({
  ...parseSection(raw),
  index: int((raw as Raw).index, 0, MAX_SECTIONS),
});

const parsePlanned = (raw: unknown): PlannedSection => ({
  ...parsePlayed(raw),
  inMs: int((raw as Raw).inMs, 0, MAX_AHEAD_MS),
});

/** The sections after the next one: later and later. */
function parseAhead(raw: unknown, next: PlannedSection | undefined): PlannedSection[] {
  if (!next || !Array.isArray(raw) || raw.length > MAX_CUE_AHEAD) throw invalid();
  const ahead = raw.map(parsePlanned);
  if (ahead.some(({ inMs }, i) => inMs <= (ahead[i - 1] ?? next).inMs)) throw invalid();
  return ahead;
}

/** The cue in a request; throws if anything is wrong with it. */
export function checkCue(body: Raw): LiveCue {
  const { play, sections = [], now, next, ahead } = body;
  if (typeof play !== 'string' || !PLAY_ID.test(play) || !Array.isArray(sections) || sections.length > MAX_SECTIONS) {
    throw invalid();
  }
  const cue: LiveCue = {
    songId: int(body.songId, 1, Number.MAX_SAFE_INTEGER),
    arrangementId: int(body.arrangementId, 0, Number.MAX_SAFE_INTEGER),
    position: int(body.position, 1, 1_000_000),
    play,
    seq: int(body.seq, 1, 1_000_000_000),
  };
  if (body.start === true) Object.assign(cue, { start: true, sections: sections.map(parseSection) });
  if (now !== undefined) cue.now = parsePlayed(now);
  if (next !== undefined) cue.next = parsePlanned(next);
  if (body.stop === true) {
    cue.stop = true;
  } else if (ahead !== undefined) {
    const plan = parseAhead(ahead, cue.next);
    if (plan.length) cue.ahead = plan;
  }
  return cue;
}
