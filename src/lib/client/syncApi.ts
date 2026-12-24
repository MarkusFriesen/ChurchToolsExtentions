import type { FileStatus, SongFileRow, SongFilesPage, SyncJobKind, SyncOverview, SyncSettings, UploadResult } from "@/lib/syncTypes";
import { postForFile, readErrorMessage, request, requestJson } from "@/lib/client/api";
import { getClientMessages } from "@/i18n/client";

/** Browser-side calls of the song synchronization API (`/api/sync/*`). */

const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
  headers: { "Content-Type": "application/json" },
});

export function fetchSyncOverview(signal?: AbortSignal): Promise<SyncOverview> {
  return requestJson<SyncOverview>("/api/sync", undefined, { signal });
}

export function startSyncJob(kind: SyncJobKind): Promise<SyncOverview> {
  return requestJson<SyncOverview>("/api/sync", jsonInit("POST", { kind }));
}

export function cancelSyncJob(): Promise<SyncOverview> {
  return requestJson<SyncOverview>("/api/sync/cancel", jsonInit("POST", {}));
}

export function saveSyncSettings(settings: SyncSettings): Promise<SyncSettings> {
  return requestJson<SyncSettings>("/api/sync/settings", jsonInit("PUT", settings));
}

export interface FileQuery {
  q: string;
  status: FileStatus | "all";
}

export function fetchSongFiles(
  query: FileQuery,
  offset: number,
  limit: number,
  signal?: AbortSignal,
): Promise<SongFilesPage> {
  const params = new URLSearchParams({ offset: String(offset), limit: String(limit) });
  if (query.q) params.set("q", query.q);
  if (query.status !== "all") params.set("status", query.status);
  return requestJson<SongFilesPage>(`/api/sync/files?${params}`, undefined, { signal });
}

/** Downloads the file from ChurchTools into the server store. */
export function pullSongFile(name: string): Promise<SongFileRow | null> {
  return requestJson<SongFileRow | null>("/api/sync/files/pull", jsonInit("POST", { name }));
}

/** Uploads the stored file to ChurchTools (replaces the arrangement's file). */
export function pushSongFile(name: string): Promise<SongFileRow | null> {
  return requestJson<SongFileRow | null>("/api/sync/files/push", jsonInit("POST", { name }));
}

/** The stored file as blob (to save it in the browser). */
export function downloadStoredFile(name: string): Promise<Blob> {
  return postForFile("/api/sync/files/content", { name }, "application/octet-stream", getClientMessages().settings.songFileType);
}

export class FileExistsError extends Error {}

/** Uploads a file from the browser into the store; throws FileExistsError if it exists and `overwrite` is false. */
export async function uploadToStore(file: File, overwrite: boolean): Promise<UploadResult> {
  const form = new FormData();
  form.append("file", file, file.name);
  if (overwrite) form.append("overwrite", "true");
  const response = await request("/api/sync/files/upload", { method: "POST", body: form });
  if (response.status === 409) throw new FileExistsError(await readErrorMessage(response));
  if (!response.ok) throw new Error(await readErrorMessage(response));
  return (await response.json()) as UploadResult;
}
