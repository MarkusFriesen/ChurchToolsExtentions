import type { ArrangementDetails, ChordProFile, ChordProList, ChordProRef, ChordProSaveRequest } from '@/lib/chordProTypes';
import type { LiveEvent } from '@/lib/liveTypes';
import type { Agenda, ArrangementFile } from '@/lib/types';
import type { ServerText } from '../http';
import type { SongPermissions } from '../songs/permissions';

/**
 * Where a church keeps its services and songs, as the user of the current request sees them. Everything the event list,
 * Live, saving a service for the offline hub, the PDF download and the chord sheet editor read comes through this
 * interface; ChurchTools (churchtools/) is the only source so far. The login, the song synchronization and the
 * SongBeamer export are not part of it: they are features of ChurchTools. Nor is the offline hub, which reads what was
 * saved (../hub/snapshots.ts).
 *
 * All methods throw `HttpError(401)` or an error with status 401 if the login has expired (see `withSource`).
 */
export interface ChurchSource {
  /** The services from `from` to `to` (`YYYY-MM-DD`). */
  listServices(from: string, to: string): Promise<Service[]>;
  /** One service; null if the user does not get it. */
  getService(serviceId: number): Promise<Service | null>;
  /** 403 unless the user can open the service. */
  requireServiceAccess(serviceId: number): Promise<void>;
  /** The order of service; null if there is none. Throws an error with status 403 if the user may not see it. */
  getAgenda(serviceId: number): Promise<Dated<Agenda> | null>;
  /** Every song of the agenda once, with all its arrangements and files; null without an agenda. */
  getAgendaSongs(serviceId: number): Promise<Dated<ServiceSong[]> | null>;
  /** The same for all users who get the same agenda and songs of the service. */
  sharingKey(serviceId: number): Promise<string>;
  /** The source refuses requests for the moment: only read what somebody is waiting for. */
  isBusy(): boolean;

  /** The name of a file by its `fileUrl`; 400 if that is not a file of this source. */
  fileName(fileUrl: string): string;
  /** The content of a file (`fileUrl`) the user may have. */
  readFile(file: FileToRead, options?: ReadFileOptions): Promise<Uint8Array>;

  /** What the user may do with songs; 403 if nothing. */
  songPermissions(): Promise<SongPermissions>;

  /** The chord sheets the user may edit; `q`: search words. */
  listChordSheets(q: string): Promise<ChordProList>;
  /** A chord sheet as it is now; 403 unless the user may edit it. */
  openChordSheet(ref: ChordProRef): Promise<ChordProFile>;
  /** Replaces a chord sheet; 409 if somebody else has changed it since it was opened. */
  saveChordSheet(request: ChordProSaveRequest): Promise<SavedChordSheet>;
}

export type Service = Omit<LiveEvent, 'songs'>;

export interface Dated<T> {
  value: T;
  /** When the source gave this answer. */
  at: number;
}

export interface ServiceFile extends ArrangementFile {
  /** Changes whenever the file does; empty if that is not known. */
  version: string;
}

export interface ServiceArrangement extends ArrangementDetails {
  id: number;
  name: string;
  isDefault: boolean;
  files: ServiceFile[];
}

export interface ServiceSong {
  id: number;
  name: string;
  categoryId: number | null;
  arrangements: ServiceArrangement[];
}

/** `version`: as in ServiceFile, if the caller has it; the source looks it up otherwise. `name`: for error messages. */
export type FileToRead = Pick<ServiceFile, 'name' | 'fileUrl'> & { version?: string };

export interface ReadFileOptions {
  /** Media types to ask for (an `Accept` header). */
  accept?: string;
  maxBytes?: number;
  timeoutMs?: number;
  /** Throws if the content is not what it should be; it is not kept in a cache then. */
  check?: (bytes: Uint8Array) => void;
}

export interface SavedChordSheet {
  version: string;
  /** It is saved, but something is left to do. */
  warning: ServerText | null;
}
