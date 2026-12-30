export interface SessionUser {
  id: number;
  firstName: string;
  lastName: string;
  /** Only in hub mode: the hub computer itself or a device that has joined. */
  hub?: 'computer' | 'device';
  /** Only for the hub computer, if its hub knows a ChurchTools: whether the person there has signed in to it. */
  churchTools?: 'signedIn' | 'signedOut';
  /** Only for the hub computer: Songs Hub runs the hub, so it has settings and can be turned off from the app. */
  songsHub?: true;
}
export interface CtEvent { id: number; name: string; description?: string | null; startDate: string; endDate: string; }
export interface AgendaItemSong { songId: number; arrangementId: number; title?: string; arrangement?: string; }
export interface AgendaItem {
  id: number;
  position: number;
  type: string;
  title: string;
  note?: string | null;
  song?: AgendaItemSong | null;
}
export interface Agenda { id: number; name: string; series?: string | null; items: AgendaItem[]; }
export interface ArrangementFile { name: string; filename: string; fileUrl: string; }
export interface Arrangement { id: number; name: string; files: ArrangementFile[]; }
export interface Song { id: number; name: string; arrangements: Arrangement[]; }
export interface ApiError { error: string; }
export interface LoginRequest {
  username: string;
  password: string;
  rememberMe?: boolean;
}

export type LoginResponse = { status: 'success'; user: SessionUser } | { status: 'totp' };
export interface MergeRequest { fileUrls: string[]; fileNames?: string[]; fileName?: string; }
/** One event id = that event's SongBeamer ZIP; several = one ZIP with a folder per agenda. */
export interface SongBeamerExportRequest { eventIds: number[]; fileName?: string; }
