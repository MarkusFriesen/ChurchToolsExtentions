import type { ChordProFile, ChordProList, ChordProRef, ChordProSaveRequest, ChordProSaveResult } from "@/lib/chordProTypes";
import { readErrorMessage, request, requestJson } from "@/lib/client/api";

/** Browser-side calls of the chord sheet editor (`/api/chordpro`). */

/** Address of the editor for a file; `from` is where "Back" leads (default: the list of chord sheets). */
export function chordEditorHref(ref: ChordProRef, from?: string): string {
  const query = new URLSearchParams({
    song: String(ref.songId),
    arrangement: String(ref.arrangementId),
    name: ref.name,
  });
  if (from) query.set("from", from);
  return `/settings/chords?${query}`;
}

export function fetchChordProList(q: string, signal?: AbortSignal): Promise<ChordProList> {
  return requestJson<ChordProList>(`/api/chordpro?${new URLSearchParams({ q })}`, undefined, { signal });
}

export function fetchChordProFile(ref: ChordProRef, signal?: AbortSignal): Promise<ChordProFile> {
  const query = new URLSearchParams({
    song: String(ref.songId),
    arrangement: String(ref.arrangementId),
    name: ref.name,
  });
  return requestJson<ChordProFile>(`/api/chordpro/file?${query}`, undefined, { signal });
}

/** The file was changed in ChurchTools since it was opened. */
export class ChangedMeanwhileError extends Error {}
/** The login expired. The page stays, so the text is not lost. */
export class LoginExpiredError extends Error {}

export async function saveChordProFile(save: ChordProSaveRequest): Promise<ChordProSaveResult> {
  // isAuthEndpoint: a 401 must not leave the page for the login, that would drop the text
  const response = await request("/api/chordpro/file", { method: "PUT", body: JSON.stringify(save) }, { isAuthEndpoint: true });
  if (response.status === 401) throw new LoginExpiredError();
  if (response.status === 409) throw new ChangedMeanwhileError(await readErrorMessage(response));
  if (!response.ok) throw new Error(await readErrorMessage(response));
  return (await response.json()) as ChordProSaveResult;
}
