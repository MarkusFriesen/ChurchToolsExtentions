// Who turns the pages of an event through ClickTrack (page cues): one run of the click leads at a time, and only the
// person who started it can go on with it, replace it or stop it. Somebody else gets in once it has stopped or fallen
// silent. What leads is remembered, for devices that join in the middle of a song. Pure: the time is passed in.

import type { CueSection, LiveCue } from '@/lib/pageCue';

/**
 * A leading run that is not heard of for this long can be replaced by anybody: ClickTrack repeats itself every 10 s
 * (pageCues.repeatMs there), so it has crashed, lost the network or is in the background.
 */
export const LEAD_SILENT_MS = 30_000;
/** A song is opened on the devices at most this often; one that is started sooner is opened with a later cue. */
const START_GAP_MS = 1_000;
/** Cues let through for an event: a second in the long run, and at once. ClickTrack sends about four at most. */
const PER_SECOND = 10;
const BURST = 20;
/** Runs remembered as stopped or replaced. */
const REMEMBERED_RUNS = 20;

interface Lead {
  /** Sender and play: nobody can speak for the run of somebody else. */
  run: string;
  sender: number;
  heardAt: number;
  latest: LiveCue;
  /** The sections of the song; null while the cue that names them has not arrived. */
  sections: CueSection[] | null;
  /** The devices were told to open the song. */
  started: boolean;
}

/** What the room of an event knows about the click track. */
export interface CueRoom {
  lead: Lead | null;
  /** Runs that were stopped: whatever still arrives from them is late. */
  over: string[];
  /** Runs that another one replaced: they do not push it aside in turn, but may go on when it is gone. */
  replaced: string[];
  tokens: number;
  tokensAt: number;
  startedAt: number;
}

export const newCueRoom = (): CueRoom =>
  ({ lead: null, over: [], replaced: [], tokens: BURST, tokensAt: 0, startedAt: -Infinity });

const remember = (runs: string[], run: string) => [...runs.filter((r) => r !== run), run].slice(-REMEMBERED_RUNS);

function takeToken(room: CueRoom, now: number): boolean {
  const refill = (Math.max(0, now - room.tokensAt) / 1000) * PER_SECOND;
  room.tokens = Math.min(BURST, room.tokens + refill);
  room.tokensAt = now;
  if (room.tokens < 1) return false;
  room.tokens--;
  return true;
}

/** The leading run, unless it has fallen silent. */
const leading = ({ lead }: CueRoom, now: number) => (lead && now - lead.heardAt < LEAD_SILENT_MS ? lead : null);

/** The latest cue as it is now, with the sections of the song. */
function restate({ latest, heardAt, sections }: Lead, now: number): LiveCue {
  const { next, ...rest } = latest;
  const inMs = next ? next.inMs - (now - heardAt) : -1;
  return {
    ...rest,
    ...(sections && { start: true, sections }),
    ...(next && inMs >= 0 && { next: { ...next, inMs } }),
  };
}

/** Takes in a cue. Returns what the devices are to be told, or null: it is dropped. */
export function admitCue(room: CueRoom, cue: LiveCue, sender: number, now: number): LiveCue | null {
  const run = `${sender}:${cue.play}`;
  if (room.over.includes(run)) return null;
  const leader = leading(room, now);
  if (leader && leader.run !== run && (leader.sender !== sender || room.replaced.includes(run))) return null;
  if (cue.stop) {
    room.over = remember(room.over, run); // also when it overtook the start
    if (room.lead?.run !== run) return null;
    room.lead = null;
    return cue;
  }
  if (!takeToken(room, now)) return null;

  const { lead } = room;
  if (lead?.run !== run) {
    if (lead) room.replaced = remember(room.replaced, lead.run);
    const fresh: Lead = { run, sender, heardAt: now, latest: cue, sections: null, started: false };
    room.lead = fresh;
    return tell(room, fresh, cue, now);
  }
  if (cue.seq > lead.latest.seq) {
    lead.latest = cue;
    lead.heardAt = now;
  } else if (!cue.start || lead.sections) {
    return null; // late; only the first cue of the run is still of use, for its sections
  }
  return tell(room, lead, cue, now);
}

/** What the devices get: once per run a start with the sections, which opens the song, else only what has changed. */
function tell(room: CueRoom, lead: Lead, cue: LiveCue, now: number): LiveCue | null {
  lead.sections = cue.sections ?? lead.sections;
  if (lead.sections && !lead.started && now - room.startedAt >= START_GAP_MS) {
    room.startedAt = now;
    lead.started = true;
    return restate(lead, now);
  }
  if (cue !== lead.latest) return null;
  const { songId, arrangementId, position, play, seq, now: sounding, next } = cue;
  return { songId, arrangementId, position, play, seq, now: sounding, next };
}

/** What a device that joins now has to know; null: no click is running. */
export function cueForJoining(room: CueRoom, now: number): LiveCue | null {
  const lead = leading(room, now);
  return lead && restate(lead, now);
}
