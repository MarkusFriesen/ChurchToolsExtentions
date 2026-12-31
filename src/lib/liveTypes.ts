// Shared types of the Live section (event list and chord sheets).

import type { PlayedSection } from './pageCue';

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
  /** A file of the planned arrangement could not be loaded: this sheet stands in for it. */
  plannedFailed?: true;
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

/**
 * Whether the click tracks of an event came along with its download: saved in ClickTrack on the hub computer; the
 * online ClickTrack is too old to give them, does not answer or refuses; ClickTrack on the hub computer did not take
 * them.
 */
export type TracksResult = 'saved' | 'tooOld' | 'unreachable' | 'refused' | 'notTaken';

/** An event saved on the server's computer for the offline hub (src/lib/server/hub/). */
export interface OfflineCopy {
  id: number;
  savedAt: string;
  /** Songs whose chord sheet could not be loaded, also if they have another one instead. */
  failed: number;
  /** Only right after the download, if the hub knows both ClickTracks. */
  tracks?: TracksResult;
}
export interface OfflineCopies {
  /** Whether events can be saved there. */
  canPrepare: boolean;
  copies: OfflineCopy[];
  /** Address of the offline hub at church, if the server knows one (HUB_LINK_URL): the devices get a link to it. */
  hubLink?: string;
  /** In hub mode: no upcoming event has been saved there, so there is nothing to list. */
  nothingPrepared?: true;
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

/**
 * A page turn whose number is further ahead than this counts as made up: real ones grow by one with each turn. Without
 * the limit a single one with the highest number there is would leave none for the others.
 */
export const MAX_SEQ_STEP = 10_000;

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

/** The song that plays now, for the hub page (GET /api/hub/now-playing). */
export interface NowPlaying {
  /** Names the run of the click (LiveCue.play). */
  play: string;
  title: string;
  /** Its click track has no sections: nothing turns its pages and slides. */
  byHand: boolean;
  /** The section that sounds; null during the count-in, and if it is not known. */
  now: PlayedSection | null;
  next: PlayedSection | null;
  /** How long `now` has been sounding. */
  sinceMs: number;
  /** Until the first click of `next`; null without one. */
  untilMs: number | null;
}

/** Why a song could not be imported into FreeShow. */
export type ImportProblem =
  /** No ChordPro file, only a PDF for example. */
  | 'noSheet'
  /** The chord sheet has no words. */
  | 'noWords'
  /** FreeShow has a show of this name, but with other words. */
  | 'nameTaken'
  /** FreeShow did not answer, or has not made the show. */
  | 'notCreated'
  /** The show is there, but not every section has its slide. */
  | 'incomplete'
  /** The show would get new slides, but one of them is on the screen. */
  | 'onScreen'
  /** The show would get new slides, but the click runs. */
  | 'clickPlays'
  /** FreeShow has not taken the new slides. */
  | 'notUpdated'
  /** FreeShow has not made the project of the event; the title is that of the project. */
  | 'noProject';

/** What came of setting up the prepared events in FreeShow (POST /api/hub/freeshow/import). */
export interface FreeShowImport {
  /** Titles of the songs that are new in FreeShow. */
  imported: string[];
  /** Titles of the songs whose show an earlier import has made, and which have got new slides now. */
  updated: string[];
  /** Names of the projects that were made or got songs. */
  projects: string[];
  failed: { title: string; problem: ImportProblem }[];
}
