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
}

/** An event with its songs; saved on the device for offline use. */
export interface LiveSetlist {
  event: Omit<LiveEvent, 'songs'>;
  songs: LiveSong[];
  fetchedAt: string;
}
