// Page cues from ClickTrack, the click-track app (POST /api/live/cue/[id]): its server is let in by a secret both
// know, and what it sends is checked before the devices get it.

import { createHash, timingSafeEqual } from 'node:crypto';
import type { LiveCue } from '@/lib/liveTypes';
import { checkCue } from '@/lib/pageCue';
import { HttpError } from './http';

const digest = (text: string) => createHash('sha256').update(text).digest();

/** Throws 401 unless the request has `Authorization: Bearer <secret>`. How long the check takes tells nothing. */
export function requireCueSecret(request: Request, secret: string): void {
  const sent = request.headers.get('authorization') ?? '';
  if (!timingSafeEqual(digest(sent), digest(`Bearer ${secret}`))) throw new HttpError(401, 'Wrong secret');
}

/** The cue in a request body; throws 400 if anything is wrong with it. */
export function parseCue(body: Record<string, unknown>): LiveCue {
  try {
    return checkCue(body);
  } catch {
    throw new HttpError(400, 'Invalid cue');
  }
}
