// Page cues from ClickTrack, the click-track app (POST /api/live/cue/[id]): its server is let in by a secret both
// know, and what it sends is checked before the devices get it. Who may lead is decided in cueLead.ts.

import { createHash, timingSafeEqual } from 'node:crypto';
import { readCue, type LiveCue } from '@/lib/pageCue';
import { HttpError } from './http';

const digest = (text: string) => createHash('sha256').update(text).digest();

/** Throws 401 unless the request has `Authorization: Bearer <secret>`. How long the check takes tells nothing. */
export function requireCueSecret(request: Request, secret: string): void {
  const sent = request.headers.get('authorization') ?? '';
  if (!timingSafeEqual(digest(sent), digest(`Bearer ${secret}`))) throw new HttpError(401, 'Wrong secret');
}

/**
 * The cue, and who sent it: the ChurchTools id of the person signed in to ClickTrack, as its server says (0: a
 * ClickTrack which does not say, or one in the offline hub).
 */
export function parseCue(body: Record<string, unknown>): { cue: LiveCue; sender: number } {
  const { sender = 0 } = body;
  const cue = readCue(body);
  if (!cue || typeof sender !== 'number' || !Number.isSafeInteger(sender) || sender < 0) {
    throw new HttpError(400, 'Invalid cue');
  }
  return { cue, sender };
}
