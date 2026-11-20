import type { SongBeamerExportRequest } from '@/lib/types';
import { withChurchTools } from '@/lib/server/auth';
import { fileResponse, sanitizeFileName } from '@/lib/server/download';
import { HttpError, readJsonObject } from '@/lib/server/http';
import { MAX_EXPORT_EVENTS, bundleExports, exportEvent, type SongBeamerExport } from '@/lib/server/songbeamer';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function parseRequest(body: Record<string, unknown>): SongBeamerExportRequest {
  const { eventIds, fileName } = body;
  if (!Array.isArray(eventIds) || eventIds.length < 1 || eventIds.length > MAX_EXPORT_EVENTS) {
    throw new HttpError(400, `Es müssen 1 bis ${MAX_EXPORT_EVENTS} Events ausgewählt sein`);
  }
  const ids = eventIds.map((id) => parseEventId(String(id)));
  if (new Set(ids).size !== ids.length) throw new HttpError(400, 'Ein Event wurde doppelt ausgewählt');
  if (fileName !== undefined && typeof fileName !== 'string') throw new HttpError(400, 'Ungültiger Dateiname');
  return { eventIds: ids, fileName };
}

/**
 * One event: the ChurchTools SongBeamer export as-is (`Schedule.col` + `.sng` files).
 * Several events: one ZIP with a folder per agenda.
 */
export async function POST(request: Request): Promise<Response> {
  return withChurchTools(async ({ client, jar }) => {
    const { eventIds, fileName } = parseRequest(await readJsonObject(request));

    const exports: SongBeamerExport[] = [];
    for (const eventId of eventIds) exports.push(await exportEvent(client, jar, eventId));

    if (exports.length === 1) {
      const [single] = exports;
      return fileResponse(single.zip, 'application/zip', sanitizeFileName(fileName ?? single.agendaName, '.zip', 'songbeamer.zip'));
    }
    return fileResponse(bundleExports(exports), 'application/zip', sanitizeFileName(fileName, '.zip', 'songbeamer.zip'));
  });
}
