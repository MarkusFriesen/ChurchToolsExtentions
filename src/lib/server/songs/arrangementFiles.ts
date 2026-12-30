import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import { describeError, getCtErrorMessage, getStatus } from '../errors';
import { HttpError } from '../http';
import { songFilesChanged } from '../source/churchtools/serviceData';

/** The files of a song arrangement in ChurchTools: listing and replacing them. */

const UPLOAD_TIMEOUT_MS = 60_000;

/** `GET /api/files/song_arrangement/{id}`: the arrangement's files incl. their ids (the song listing has none). */
export async function arrangementFiles(
  client: ChurchToolsClient,
  arrangementId: number,
): Promise<{ id: number; name: string }[]> {
  let raw: unknown;
  try {
    raw = await client.get<unknown>(`/files/song_arrangement/${arrangementId}`);
  } catch (err) {
    if (getStatus(err) === 404) throw new HttpError(404, (m) => m.arrangementGone);
    throw err;
  }
  const files = Array.isArray(raw) ? (raw as { id?: unknown; name?: unknown }[]) : [];
  return files
    .filter((f) => typeof f?.id === 'number' && f.id > 0 && typeof f.name === 'string')
    .map((f) => ({ id: f.id as number, name: f.name as string }));
}

/** Ids of the files in an upload response (`{ data: CtFile[] }`, already unwrapped by the client). */
function uploadedIds(response: unknown): Set<number> {
  const files = Array.isArray(response) ? (response as { id?: unknown }[]) : [];
  return new Set(files.map((f) => f?.id).filter((id): id is number => typeof id === 'number'));
}

/**
 * Uploads a file to a ChurchTools arrangement and removes its previous versions there (ChurchTools has no
 * "replace file" endpoint): `POST /api/files/song_arrangement/{id}` with multipart `files[]`, then
 * `DELETE /api/files/{oldId}`. All writes send the CSRF token.
 */
export async function replaceArrangementFile(
  client: ChurchToolsClient,
  arrangementId: number,
  fileName: string,
  bytes: Uint8Array,
  previousIds: number[],
): Promise<{ newIds: Set<number>; deleteFailed: boolean }> {
  client.setLoadCSRFForAPI(); // put/patch/deleteApi() only send the CSRF token with this flag
  const form = new FormData();
  form.append('files[]', new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' }), fileName);
  let newIds: Set<number>;
  try {
    newIds = uploadedIds(await client.post(`/files/song_arrangement/${arrangementId}`, form, { timeout: UPLOAD_TIMEOUT_MS }));
  } catch (err) {
    if (getStatus(err) === 401) throw err;
    if (getStatus(err) === 403) throw new HttpError(403, (m) => m.noFileEditPermission);
    console.error(`[songs] upload failed: ${describeError(err)}`);
    const detail = getCtErrorMessage(err);
    throw new HttpError(502, (m) => m.uploadFailed(detail ?? null));
  }

  let deleteFailed = false;
  try {
    for (const id of previousIds) {
      if (newIds.has(id)) continue;
      try {
        await client.deleteApi(`/files/${id}`);
      } catch (err) {
        if (getStatus(err) === 401) throw err;
        console.error(`[songs] delete of the previous file failed: ${describeError(err)}`);
        deleteFailed = true;
      }
    }
  } finally {
    songFilesChanged(); // the new file is there in any case
  }
  return { newIds, deleteFailed };
}
