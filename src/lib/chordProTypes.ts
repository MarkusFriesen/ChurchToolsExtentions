// Types of the chord sheet editor (/settings/chords), shared by client and server.

/** Where a ChordPro file is in ChurchTools. */
export interface ChordProRef {
  songId: number;
  arrangementId: number;
  /** File name in ChurchTools. */
  name: string;
}

/** A file in the editor's list; only files the user may edit are listed. */
export interface ChordProListItem extends ChordProRef {
  songName: string;
  arrangementName: string;
}

export interface ChordProList {
  /** The first matches, sorted by song. */
  items: ChordProListItem[];
  /** Number of all matches. */
  total: number;
  /** When the ChurchTools listing was last loaded, null = never. */
  fetchedAt: string | null;
}

/** What ChurchTools knows about an arrangement; null = not filled in there. */
export interface ArrangementDetails {
  key: string | null;
  bpm: number | null;
  /** Time signature, e.g. "4/4". */
  beat: string | null;
}

/** A file opened in the editor. */
export interface ChordProFile extends ChordProListItem {
  /** The text with "\n" line ends. */
  text: string;
  /** Of the file's arrangement; the editor adds what the text does not state. */
  details: ArrangementDetails;
  /** Hash of the file in ChurchTools; a save sends it back, so a change made there meanwhile is noticed. */
  version: string;
}

export interface ChordProSaveRequest extends ChordProRef {
  text: string;
  version: string;
  /** Save even if the file was changed in ChurchTools since `version`. */
  overwrite?: boolean;
}

export interface ChordProSaveResult {
  version: string;
  /** The new file is in ChurchTools, but something is left to do there (in the user's language). */
  warning: string | null;
}
