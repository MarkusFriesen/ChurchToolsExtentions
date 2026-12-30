// Page cues from ClickTrack, the click-track app: their type, and the check of what arrives, for the server and for the
// devices. The format is described in "Format of a cue" in DOCUMENTATION.md, for both apps; in ClickTrack it is PageCue
// (src/lib/page-cue.ts there).

/** The sections ClickTrack knows. A new one is added here before it is added there. */
export const CUE_KINDS = [
  'intro', 'verse', 'prechorus', 'chorus', 'bridge', 'instrumental', 'interlude', 'tag', 'outro', 'ending',
] as const;
export type CueKind = (typeof CUE_KINDS)[number];

/** A section as the click track calls it, e.g. verse 2. */
export interface CueSection { kind: CueKind; n?: number }

/** What people call it, e.g. "Verse 2". */
export const cueName = (names: Record<CueKind, string>, { kind, n }: CueSection): string =>
  (n === undefined ? names[kind] : `${names[kind]} ${n}`);

/** `index`: its place in the track, which tells a repeated chorus from the first one. */
export interface PlayedSection extends CueSection { index: number }
/** `inMs`: milliseconds until its first click. */
export interface PlannedSection extends PlayedSection { inMs: number }

/** Where the click track of a song is, as ClickTrack says it. */
export interface LiveCue {
  songId: number;
  arrangementId: number;
  /** As LiveSong.position. */
  position: number;
  /** Names one run of the click, from Play to its end. */
  play: string;
  /** Increases within a run; one that is not higher than the last came late. */
  seq: number;
  /** This cue names the sections of the song (none: the click has no sections): the first of a run, and maybe later. */
  start?: true;
  sections?: CueSection[];
  /** The section that sounds; missing during the count-in. */
  now?: PlayedSection;
  /** The next section; missing when nothing is known to follow. */
  next?: PlannedSection;
  /**
   * The sections after `next`, as the click plays them if nobody touches anything: later and later. The devices follow
   * this plan by themselves while they have no connection.
   */
  ahead?: PlannedSection[];
  /** The click has stopped. */
  stop?: true;
  /**
   * The sender promises another cue of this run within so many milliseconds. When none comes for three times as long,
   * the server ends the run (src/lib/server/cueMemory.ts). Missing from other versions of ClickTrack.
   */
  aliveMs?: number;
}

/** Sync stream event `cue`: a cue as the server passes it on to the devices (src/hooks/live/useClickCues.ts). */
export interface StreamedCue extends LiveCue {
  /** When the server sent it, on the server's own steady clock (as in the event `ping`): it may arrive late. */
  sentAt?: number;
  /**
   * Only with `stop`: the server made it up because nothing came from the click any more. A later cue of the run makes
   * it go on.
   */
  lost?: true;
  /**
   * Not a new cue but the latest one again, brought up to date, for a device that has just connected. Unless the click
   * has stopped it is a `start`. The device may know its `seq` already.
   */
  replay?: true;
}

/**
 * A song without sections in its click track starts: it is opened, and from then on somebody turns by hand. Only the
 * cue that starts a run says so for sure.
 */
export const startsByHand = ({ start, stop, sections, now, next }: LiveCue): boolean =>
  start === true && !stop && !sections?.length && !now && !next;

export const CUE_LIMITS = {
  /** The whole message. */
  bytes: 16 * 1024,
  /** ClickTrack names every section of the track, also repeated ones; it has 100 at most, and lets 200 through. */
  sections: 200,
  /** As in "Verse 2". */
  sectionNumber: 99,
  index: 200,
  /** Sections in the plan after the next one. */
  ahead: 64,
  position: 1_000_000,
  seq: 1_000_000_000,
  /** Time until a section starts. */
  aheadMs: 24 * 60 * 60 * 1000,
  minAliveMs: 1000,
  maxAliveMs: 60_000,
} as const;
const PLAY_ID = /^[a-z0-9-]{1,40}$/;

type Raw = Record<string, unknown>;

/** Thrown inside of this file only. */
class Malformed extends Error {}

const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null;

function int(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw new Malformed();
  return value;
}

/** Undefined for a kind that only a newer ClickTrack knows. */
function readSection(raw: unknown): CueSection | undefined {
  if (!isRecord(raw) || typeof raw.kind !== 'string') throw new Malformed();
  const kind = CUE_KINDS.find((k) => k === raw.kind);
  if (!kind) return undefined;
  return raw.n === undefined ? { kind } : { kind, n: int(raw.n, 1, CUE_LIMITS.sectionNumber) };
}

function readPlayed(raw: unknown): PlayedSection | undefined {
  const section = readSection(raw);
  return section && { ...section, index: int((raw as Raw).index, 0, CUE_LIMITS.index) };
}

function readSections(raw: unknown = []): CueSection[] {
  if (!Array.isArray(raw) || raw.length > CUE_LIMITS.sections) throw new Malformed();
  return raw.map(readSection).filter((s) => s !== undefined);
}

/** A section to come; its time counts even if its kind is not known. */
function readPlanned(raw: unknown): { inMs: number; section?: PlannedSection } {
  const played = readPlayed(raw);
  const inMs = int((raw as Raw).inMs, 0, CUE_LIMITS.aheadMs);
  return { inMs, section: played && { ...played, inMs } };
}

/**
 * The sections after the next one, which starts in `nextIn`: later and later. None if anything is wrong with them: the
 * plan is only for devices without connection, and no reason to lose what sounds now and next.
 */
function readAhead(raw: unknown, nextIn: number): PlannedSection[] {
  if (!Array.isArray(raw) || raw.length > CUE_LIMITS.ahead) return [];
  try {
    const ahead = raw.map(readPlanned);
    if (ahead.some(({ inMs }, i) => inMs <= (ahead[i - 1]?.inMs ?? nextIn))) return [];
    return ahead.map((s) => s.section).filter((s) => s !== undefined);
  } catch (err) {
    if (err instanceof Malformed) return [];
    throw err;
  }
}

function read(raw: unknown): LiveCue {
  if (!isRecord(raw) || typeof raw.play !== 'string' || !PLAY_ID.test(raw.play)) throw new Malformed();
  const cue: LiveCue = {
    songId: int(raw.songId, 1, Number.MAX_SAFE_INTEGER),
    arrangementId: int(raw.arrangementId, 0, Number.MAX_SAFE_INTEGER),
    position: int(raw.position, 1, CUE_LIMITS.position),
    play: raw.play,
    seq: int(raw.seq, 1, CUE_LIMITS.seq),
  };
  if (raw.start === true) {
    cue.start = true;
    cue.sections = readSections(raw.sections);
  }
  const now = raw.now === undefined ? undefined : readPlayed(raw.now);
  if (now) cue.now = now;
  if (raw.next !== undefined) {
    const { inMs, section } = readPlanned(raw.next);
    const ahead = raw.stop === true ? [] : readAhead(raw.ahead, inMs);
    // without a next section of a known kind, the first known one after it is next
    const [next, ...rest] = section ? [section, ...ahead] : ahead;
    if (next) cue.next = next;
    if (rest.length) cue.ahead = rest;
  }
  if (raw.stop === true) cue.stop = true;
  if (raw.aliveMs !== undefined) cue.aliveMs = int(raw.aliveMs, CUE_LIMITS.minAliveMs, CUE_LIMITS.maxAliveMs);
  return cue;
}

function orNull<T>(reading: () => T): T | null {
  try {
    return reading();
  } catch (err) {
    if (err instanceof Malformed) return null;
    throw err;
  }
}

/**
 * The cue in a message from ClickTrack, with nothing in it but what is known and in range; null for a malformed one.
 * Sections of a kind that is not known are left out, so a newer ClickTrack does no harm. A plan (`ahead`) with anything
 * wrong is left out as a whole.
 */
export const readCue = (raw: unknown): LiveCue | null => orNull(() => read(raw));

/** The same for a cue from this app's server, with what the server adds. */
export const readStreamedCue = (raw: unknown): StreamedCue | null => orNull(() => {
  const cue: StreamedCue = read(raw);
  const { sentAt, lost, replay } = raw as Raw;
  if (sentAt !== undefined) cue.sentAt = int(sentAt, 0, Number.MAX_SAFE_INTEGER);
  if (lost === true && cue.stop) cue.lost = true;
  if (replay === true) cue.replay = true;
  return cue;
});
