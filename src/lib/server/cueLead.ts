// Who turns the pages of an event through ClickTrack (page cues): one run of the click leads at a time, and only the
// person who started it can go on with it, replace it or stop it. Somebody else gets in once it has stopped or fallen
// silent. This only says whether a cue counts; the order of the cues and what the devices get is up to cueMemory.ts.
// Pure: the time (ms, any steady clock) is passed in.

import { rememberRun } from '@/lib/clickRuns';
import type { LiveCue } from '@/lib/pageCue';

/** A sender that has promised a cue within `aliveMs` is gone, not just late, after so many times that. */
const MISSED = 3;
/**
 * One that promises nothing: ClickTrack then repeats itself every 10 s (pageCues.repeatMs there), so it has crashed,
 * lost the network or is in the background.
 */
export const LEAD_SILENT_MS = 30_000;
/** Cues let through for an event: a second in the long run, and at once. ClickTrack sends about four at most. */
const PER_SECOND = 10;
const BURST = 20;

/** After how long without a cue its sender is gone. */
export const silentAfter = ({ aliveMs }: Pick<LiveCue, 'aliveMs'>): number =>
  (aliveMs ? MISSED * aliveMs : LEAD_SILENT_MS);

interface Lead {
  sender: number;
  play: string;
  /** From then on anybody can take over. */
  silentAt: number;
}

export interface CueLead {
  lead: Lead | null;
  /** Runs (runOf) that were stopped: whatever still arrives from them is late. */
  over: string[];
  /** Runs that another one replaced: they do not push it aside in turn, but may go on when it is gone. */
  replaced: string[];
  tokens: number;
  tokensAt: number;
}

export const newCueLead = (): CueLead => ({ lead: null, over: [], replaced: [], tokens: BURST, tokensAt: 0 });

const runOf = (sender: number, play: string) => `${sender}:${play}`;

function takeToken(room: CueLead, now: number): boolean {
  const refill = (Math.max(0, now - room.tokensAt) / 1000) * PER_SECOND;
  room.tokens = Math.min(BURST, room.tokens + refill);
  room.tokensAt = now;
  if (room.tokens < 1) return false;
  room.tokens--;
  return true;
}

/** Everybody else goes by the name of a run alone, so nobody may use that of somebody else's. */
function isForeign({ lead, over, replaced }: CueLead, sender: number, play: string): boolean {
  if (lead?.play === play) return lead.sender !== sender;
  return [...over, ...replaced].some((r) => r.endsWith(`:${play}`) && r !== runOf(sender, play));
}

/** Whether a cue counts; if so, its run leads from now on (or has stopped). */
export function admitCue(room: CueLead, cue: LiveCue, sender: number, now: number): boolean {
  const { play } = cue;
  const run = runOf(sender, play);
  if (room.over.includes(run) || isForeign(room, sender, play)) return false;
  const { lead } = room;
  const other = lead && lead.play !== play ? lead : null;
  const kept = other !== null && now < other.silentAt;
  if (cue.stop) {
    room.over = rememberRun(room.over, run); // also when it overtook the start
    if (kept) return false;
    if (!other) room.lead = null;
    return true;
  }
  if (kept && (other.sender !== sender || room.replaced.includes(run))) return false;
  if (!takeToken(room, now)) return false;
  if (other) room.replaced = rememberRun(room.replaced, runOf(other.sender, other.play));
  room.lead = { sender, play, silentAt: now + silentAfter(cue) };
  return true;
}

/** The server has given up this run: it may go on, but anybody can take over. */
export function loseLead({ lead }: CueLead, play: string): void {
  if (lead?.play === play) lead.silentAt = -Infinity;
}
