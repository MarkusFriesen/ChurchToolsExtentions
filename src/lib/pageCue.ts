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
/** `index`: its place in the track, which tells a repeated chorus from the first one. */
export interface PlayedSection extends CueSection { index: number }

/** Sync stream event `cue`: where the click track of a song is (src/hooks/live/useClickCues.ts). */
export interface LiveCue {
  songId: number;
  arrangementId: number;
  /** As LiveSong.position. */
  position: number;
  /** Names one run of the click, from Play to its end. */
  play: string;
  /** Increases within a run; one that is not higher than the last came late. */
  seq: number;
  /** This cue names the sections of the song (none: the click has no sections): the first of a run, and some later. */
  start?: true;
  sections?: CueSection[];
  /** The section that sounds; missing during the count-in. */
  now?: PlayedSection;
  /** The next section and the milliseconds until its first click; missing when nothing is known to follow. */
  next?: PlayedSection & { inMs: number };
  /** The click has stopped. */
  stop?: true;
}

export const CUE_LIMITS = {
  /** The whole message. */
  bytes: 16 * 1024,
  sections: 60,
  /** As in "Verse 2". */
  sectionNumber: 99,
  /** A track in ClickTrack has 100 sections at most. */
  index: 200,
  position: 1_000_000,
  seq: 1_000_000_000,
  /** Time until the next section. */
  aheadMs: 24 * 60 * 60 * 1000,
} as const;
const PLAY_ID = /^[a-z0-9-]{1,40}$/;

type Raw = Record<string, unknown>;

/** Thrown inside of readCue only. */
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
  const next = raw.next === undefined ? undefined : readPlayed(raw.next);
  if (next) cue.next = { ...next, inMs: int((raw.next as Raw).inMs, 0, CUE_LIMITS.aheadMs) };
  if (raw.stop === true) cue.stop = true;
  return cue;
}

/**
 * The cue in a message, with nothing in it but what is known and in range; null for a malformed one. Sections of a kind
 * that is not known are left out, so a newer ClickTrack does no harm.
 */
export function readCue(raw: unknown): LiveCue | null {
  try {
    return read(raw);
  } catch (err) {
    if (err instanceof Malformed) return null;
    throw err;
  }
}
