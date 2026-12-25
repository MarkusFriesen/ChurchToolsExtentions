// Page cues from ClickTrack, the click-track app (POST /api/live/cue/[id]): its server is let in by a secret both
// know, and what it sends is checked before the devices get it.

import { createHash, timingSafeEqual } from 'node:crypto';
import { CUE_KINDS, type CueSection, type LiveCue, type PlayedSection } from '@/lib/liveTypes';
import { HttpError } from './http';

type Raw = Record<string, unknown>;

const PLAY_ID = /^[a-z0-9-]{1,40}$/;
const MAX_SECTIONS = 200;
/** Longest time until the next section. */
const MAX_AHEAD_MS = 24 * 60 * 60 * 1000;

const digest = (text: string) => createHash('sha256').update(text).digest();

/** Throws 401 unless the request has `Authorization: Bearer <secret>`. How long the check takes tells nothing. */
export function requireCueSecret(request: Request, secret: string): void {
  const sent = request.headers.get('authorization') ?? '';
  if (!timingSafeEqual(digest(sent), digest(`Bearer ${secret}`))) throw new HttpError(401, 'Wrong secret');
}

function int(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new HttpError(400, 'Invalid cue');
  }
  return value;
}

function parseSection(raw: unknown): CueSection {
  const { kind, n } = (typeof raw === 'object' && raw !== null ? raw : {}) as Raw;
  const known = CUE_KINDS.find((k) => k === kind);
  if (!known) throw new HttpError(400, 'Invalid cue');
  return n === undefined ? { kind: known } : { kind: known, n: int(n, 1, 99) };
}

const parsePlayed = (raw: unknown): PlayedSection => ({
  ...parseSection(raw),
  index: int((raw as Raw).index, 0, MAX_SECTIONS),
});

export function parseCue(body: Raw): LiveCue {
  const { play, sections = [], now, next } = body;
  if (typeof play !== 'string' || !PLAY_ID.test(play) || !Array.isArray(sections) || sections.length > MAX_SECTIONS) {
    throw new HttpError(400, 'Invalid cue');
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
  if (next !== undefined) cue.next = { ...parsePlayed(next), inMs: int((next as Raw).inMs, 0, MAX_AHEAD_MS) };
  if (body.stop === true) cue.stop = true;
  return cue;
}
