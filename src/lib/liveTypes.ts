// Shared types of the Live section (event list and chord sheets).

/** An event in the Live list, with the number of songs in its agenda. */
export interface LiveEvent {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  songs: number;
}

/** The ChordPro text of a song, as found in ChurchTools. */
export interface LiveChordPro {
  /** File name in ChurchTools. */
  file: string;
  /** Name of the arrangement the file belongs to. */
  arrangement: string;
  /** Id of that arrangement (missing in setlists saved by older versions of the app). */
  arrangementId?: number;
  /** True when the file is not from the planned arrangement but from another one of the song. */
  otherArrangement: boolean;
  text: string;
}

export type LiveChordProStatus = 'ok' | 'missing' | 'failed';

/** One planned song of an event, in agenda order. */
export interface LiveSong {
  /** 1-based position among the songs of the agenda. */
  position: number;
  songId: number;
  arrangementId: number;
  title: string;
  arrangement: string;
  /** Key of the arrangement in ChurchTools, e.g. "G" or "Em". */
  key: string | null;
  bpm: number | null;
  beat: string | null;
  chordPro: LiveChordPro | null;
  chordProStatus: LiveChordProStatus;
  /** The user may edit the song's files in ChurchTools (missing in setlists saved by older versions of the app). */
  canEdit?: boolean;
}

/** An event with its songs; saved on the device for offline use. */
export interface LiveSetlist {
  event: Omit<LiveEvent, 'songs'>;
  songs: LiveSong[];
  fetchedAt: string;
}

/** An event saved on the server's computer for the offline hub (src/lib/server/hub/). */
export interface OfflineCopy {
  id: number;
  savedAt: string;
  /** Songs whose chord sheet could not be loaded. */
  failed: number;
}
export interface OfflineCopies {
  /** Whether events can be saved there. */
  canPrepare: boolean;
  copies: OfflineCopy[];
  /** Address of the offline hub at church, if the server knows one (HUB_LINK_URL): the devices get a link to it. */
  hubLink?: string;
}

/**
 * A place in an event's song list, as the devices that follow each other (Live sync) exchange it: the song (by its
 * agenda position and id, so lists fetched at different times still match) and the section at the top of the screen.
 */
export interface LiveSyncPosition {
  /** Agenda position of the song (LiveSong.position). */
  position: number;
  songId: number;
  /** Index in the song list, the fallback when position and id do not match. */
  index: number;
  /** Index of the section (data-block) at the top of the screen; 0 = start of the song. */
  block: number;
  /** Line of that section at the top of the screen; missing (older app versions) = its first. */
  line?: number;
  /** The end of the song, whatever is at the top of the screen then. */
  end?: boolean;
}

/**
 * What a device sees of a song, for the others whose screen shows more or less (Live sync). Lines are counted through
 * the whole song (src/lib/client/liveSync/pages.ts), so they are the same on every screen and text size.
 */
export interface LiveSyncView {
  /** The song, as in LiveSyncPosition. */
  position: number;
  songId: number;
  /** First and last line that is on the screen completely. */
  first: number;
  last: number;
  /** Nothing of the song is left above / below the screen. */
  atStart: boolean;
  atEnd: boolean;
  /**
   * The group's place this device had followed to (placeKey in liveSync/pages.ts): tells a late report from a current
   * one.
   */
  place?: string;
}

/** Sync stream event `move` (and `state` right after connecting): where the group is now and who moved there. */
export interface LiveSyncMove {
  pos: LiveSyncPosition;
  /** First name of the person who turned the page. */
  by: string;
  /** Sync client id of the device that turned the page. */
  from: string;
  /** What that device sees there. */
  view?: LiveSyncView;
  /**
   * Number of the page turn. It can arrive on two ways (directly and through the server) and late; only one with a
   * higher number than the current place counts, between equal numbers the one with the higher `from`.
   */
  seq?: number;
}

/** The sections ClickTrack, the click-track app, knows. */
export const CUE_KINDS = [
  'intro', 'verse', 'prechorus', 'chorus', 'bridge', 'instrumental', 'interlude', 'tag', 'outro', 'ending',
] as const;
export type CueKind = (typeof CUE_KINDS)[number];

/** A section as the click track calls it, e.g. verse 2. */
export interface CueSection { kind: CueKind; n?: number }
/** `index`: its place in the track, which tells a repeated chorus from the first one. */
export interface PlayedSection extends CueSection { index: number }
/** `inMs`: milliseconds until its first click. */
export interface PlannedSection extends PlayedSection { inMs: number }

/**
 * Sync stream event `cue`: where the click track of a song is (src/hooks/live/useClickCues.ts). The same type is
 * PageCue in ClickTrack (src/lib/page-cue.ts).
 */
export interface LiveCue {
  songId: number;
  arrangementId: number;
  /** As LiveSong.position. */
  position: number;
  /** Names one run of the click, from Play to its end. */
  play: string;
  /** Increases within a run; one that is not higher than the last came late. */
  seq: number;
  /** First cue of a run, with all sections of the song in order (none: the click has no sections). */
  start?: true;
  sections?: CueSection[];
  /** The section that sounds; missing during the count-in. */
  now?: PlayedSection;
  /** The next section and the milliseconds until its first click; missing when nothing is known to follow. */
  next?: PlannedSection;
  /**
   * The sections after `next`, as the click plays them if nobody touches anything: later and later, at most
   * MAX_CUE_AHEAD. The devices follow this plan by themselves while they have no connection.
   */
  ahead?: PlannedSection[];
  /** The click has stopped. */
  stop?: true;
  /**
   * The sender promises another cue of this run within so many milliseconds. When none comes for three times as long,
   * the server ends the run (src/lib/server/cueMemory.ts). Missing from older versions of ClickTrack.
   */
  aliveMs?: number;
}

export const MAX_CUE_AHEAD = 64;

/** A cue as the server passes it on to the devices. */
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

/** Sync stream event `presence`: the devices following along in this event. */
export interface LiveSyncPresence {
  clients: LiveSyncPeer[];
  /** Highest number of a page turn (LiveSyncMove.seq) in this event so far. */
  seq?: number;
}

/**
 * Sync stream event `signal`: what another device needs to connect directly (src/lib/client/liveSync/directPeers.ts).
 */
export interface LiveSyncSignal {
  from: string;
  signal: unknown;
}

/** A device following along. `view` is missing until it has reported what it sees (older app versions never do). */
export interface LiveSyncPeer {
  id: string;
  name: string;
  view?: LiveSyncView;
  /** The device can connect directly to others in the same network. */
  direct?: boolean;
}

/** Sync stream event `view`: what another device sees now. */
export interface LiveSyncViewChange {
  id: string;
  view: LiveSyncView;
}
