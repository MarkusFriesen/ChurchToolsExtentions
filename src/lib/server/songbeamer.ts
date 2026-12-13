import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import type { CookieJar } from 'tough-cookie';
import { unzipSync, zipSync, type Zippable } from 'fflate';
import { getStatus } from './churchtools';
import { downloadChurchToolsFile, resolveChurchToolsUrl, sanitizeFileName } from './download';
import { HttpError } from './http';
import { toAgenda } from './mappers';

/**
 * SongBeamer export of event agendas (port of the C# `EventSynchronizer.DownloadSongBeamerScheduleFromEvent`).
 * ChurchTools builds a ZIP with the schedule (`Schedule.col`) and the `.sng` files of all planned songs.
 */

export const MAX_EXPORT_EVENTS = 10;
const MAX_EXPORT_BYTES = 50 * 1024 * 1024;
/** Upper bound for the unpacked size when several exports are bundled (zip bomb protection). */
const MAX_BUNDLE_UNPACKED_BYTES = 200 * 1024 * 1024;
const EXPORT_TIMEOUT_MS = 60_000;

/** Same options as the C# tool: songs included, no arrangement name / category in the song names. */
const EXPORT_OPTIONS = { appendArrangement: false, exportSongs: true, withCategory: false };

export interface SongBeamerExport {
  eventId: number;
  agendaName: string;
  zip: Uint8Array;
}

interface ExportResponse {
  url?: unknown;
}

const isZip = (bytes: Uint8Array): boolean =>
  bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05) && (bytes[3] === 0x04 || bytes[3] === 0x06);

/** Exports the agenda of one event as SongBeamer ZIP, downloaded with the user's session. */
export async function exportEvent(client: ChurchToolsClient, jar: CookieJar, eventId: number): Promise<SongBeamerExport> {
  let agendaId: number;
  let agendaName: string;
  try {
    const agenda = toAgenda(await client.get<unknown>(`/events/${eventId}/agenda`));
    agendaId = agenda.id;
    agendaName = agenda.name || `Event ${eventId}`;
  } catch (err) {
    if (!(err instanceof HttpError) && getStatus(err) === 404) {
      throw new HttpError(404, 'Für dieses Event gibt es keinen Ablaufplan');
    }
    throw err;
  }
  if (agendaId <= 0) throw new HttpError(404, 'Für dieses Event gibt es keinen Ablaufplan');

  // Mutating ChurchTools call: send the CSRF token like the ChurchTools web app does.
  client.setLoadCSRFForAPI();
  const result = await client.post<ExportResponse>(`/agendas/${agendaId}/export?target=SONG_BEAMER`, EXPORT_OPTIONS, {
    timeout: EXPORT_TIMEOUT_MS,
  });
  if (typeof result?.url !== 'string' || !result.url) {
    throw new HttpError(502, `ChurchTools hat für „${agendaName}“ keinen Export geliefert`);
  }

  const url = resolveChurchToolsUrl(result.url);
  const { bytes } = await downloadChurchToolsFile(jar, url, {
    name: `${agendaName}.zip`,
    accept: 'application/zip,application/octet-stream,*/*',
    maxBytes: MAX_EXPORT_BYTES,
    timeoutMs: EXPORT_TIMEOUT_MS,
  });
  if (!isZip(bytes)) {
    throw new HttpError(502, `Der SongBeamer-Export von „${agendaName}“ ist keine gültige ZIP-Datei (Sitzung abgelaufen?)`);
  }
  return { eventId, agendaName, zip: bytes };
}

/** Removes leading slashes and refuses `..` segments, so the bundle never contains paths outside its folder. */
function safeEntryPath(name: string): string | null {
  const parts = name.replace(/\\/g, '/').split('/').filter((p) => p && p !== '.');
  if (parts.length === 0 || parts.some((p) => p === '..')) return null;
  return parts.join('/');
}

function uniqueFolderName(name: string, used: Set<string>): string {
  const base = sanitizeFileName(name, '', '') || 'Event';
  let candidate = base;
  for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${base} (${n})`;
  used.add(candidate.toLowerCase());
  return candidate;
}

/**
 * Combines several SongBeamer exports into one ZIP with one folder per agenda, so every
 * `Schedule.col` keeps pointing to its own song files.
 */
export function bundleExports(exports: SongBeamerExport[]): Uint8Array {
  const used = new Set<string>();
  const bundle: Zippable = {};
  let unpacked = 0;

  for (const item of exports) {
    const folder = uniqueFolderName(item.agendaName, used);
    let files: Record<string, Uint8Array>;
    try {
      files = unzipSync(item.zip, {
        filter: (file) => {
          unpacked += file.originalSize;
          if (unpacked > MAX_BUNDLE_UNPACKED_BYTES) throw new HttpError(422, 'Die SongBeamer-Exporte sind zu groß');
          return true;
        },
      });
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(502, `Der SongBeamer-Export von „${item.agendaName}“ konnte nicht gelesen werden`);
    }
    for (const [name, content] of Object.entries(files)) {
      const path = safeEntryPath(name);
      if (path && !name.endsWith('/')) bundle[`${folder}/${path}`] = content;
    }
  }
  return zipSync(bundle, { level: 6 });
}
