import type {
  Agenda,
  ApiError,
  LoginRequest,
  LoginResponse,
  MergeRequest,
  Song,
  SongBeamerExportRequest,
} from "@/lib/types";
import type { FreeShowImport, LiveEvent, LiveSetlist, OfflineCopies, OfflineCopy } from "@/lib/liveTypes";
import { clearSavedSetlists } from "@/lib/client/liveStore";
import { getClientMessages } from "@/i18n/client";

/** The server could not be reached (offline, or the server is down). */
export class NetworkError extends Error {
  constructor() {
    super(getClientMessages().download.errors.serverUnreachable);
    this.name = "NetworkError";
  }
}

/** Nobody is signed in to ChurchTools any more, on a page that also works without. */
class SignedOutError extends Error {
  constructor() {
    super(getClientMessages().hub.page.signedOut);
    this.name = "SignedOutError";
  }
}

interface RequestOptions {
  /** Auth endpoints must not trigger the "redirect to /login on 401" behaviour. */
  isAuthEndpoint?: boolean;
  signal?: AbortSignal;
}

export async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as Partial<ApiError>;
    if (body && typeof body.error === "string" && body.error) return body.error;
  } catch {
    // body was not JSON; fall through
  }
  return getClientMessages().download.errors.requestFailed(response.status);
}

export async function request(
  path: string,
  init: RequestInit = {},
  { isAuthEndpoint = false, signal }: RequestOptions = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  // FormData bodies get their multipart Content-Type (with boundary) from the browser
  if (init.body !== undefined && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers,
      credentials: "same-origin",
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new NetworkError();
  }

  if (response.status === 401 && !isAuthEndpoint) {
    // the hub's page stays: it is needed during the service, and offers the login itself
    if (window.location.pathname === "/hub") throw new SignedOutError();
    // Hard navigation on purpose: resets all client state. The Live section comes back to where it was after the login.
    const here = window.location.pathname + window.location.search;
    window.location.assign(here.startsWith("/live") ? `/login?next=${encodeURIComponent(here)}` : "/login");
    // The page is navigating away; never resolve so callers don't flash an error.
    return new Promise<Response>(() => {});
  }
  return response;
}

export async function requestJson<T>(
  path: string,
  init?: RequestInit,
  options?: RequestOptions,
): Promise<T> {
  const response = await request(path, init, options);
  if (!response.ok) throw new Error(await readErrorMessage(response));
  return (await response.json()) as T;
}

/** A request with a JSON body. Routes that change something ask for the content type also without a body. */
export const jsonInit = (method: "POST" | "PUT", body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
  headers: { "Content-Type": "application/json" },
});

const postJson = (body?: unknown) => jsonInit("POST", body);

export function login(
  username: string,
  password: string,
  rememberMe: boolean,
): Promise<LoginResponse> {
  const body: LoginRequest = { username, password, rememberMe };
  return requestJson<LoginResponse>(
    "/api/auth/login",
    postJson(body),
    { isAuthEndpoint: true },
  );
}

export function submitTotp(code: string): Promise<LoginResponse> {
  return requestJson<LoginResponse>("/api/auth/totp", postJson({ code }), {
    isAuthEndpoint: true,
  });
}

export async function logout(): Promise<void> {
  // the saved setlists of the Live section belong to the person who logs out
  await clearSavedSetlists();
  const response = await request("/api/auth/logout", postJson(), {
    isAuthEndpoint: true,
  });
  if (!response.ok && response.status !== 401) {
    throw new Error(await readErrorMessage(response));
  }
}

export async function fetchAgenda(
  eventId: number,
  signal?: AbortSignal,
): Promise<Agenda | null> {
  const response = await request(`/api/events/${eventId}/agenda`, undefined, {
    signal,
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(await readErrorMessage(response));
  return (await response.json()) as Agenda;
}

export function fetchSongs(eventId: number, signal?: AbortSignal): Promise<Song[]> {
  return requestJson<Song[]>(`/api/events/${eventId}/songs`, undefined, { signal });
}

/**
 * Events of the event list: in the range, on the given weekdays (0 = Sunday), with at least one song. The offline hub
 * lists the prepared ones, or with `fromChurchTools` on its own computer those of ChurchTools.
 */
export function fetchLiveEvents(
  { from, to, days, fromChurchTools }: { from: string; to: string; days: number[]; fromChurchTools: boolean },
  signal?: AbortSignal,
): Promise<LiveEvent[]> {
  const query = new URLSearchParams({
    from,
    to,
    days: days.join(","),
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    ...(fromChurchTools && { source: "churchtools" }),
  });
  return requestJson<LiveEvent[]>(`/api/live/events?${query}`, undefined, { signal });
}

/** An event with its songs and their ChordPro texts. */
export function fetchLiveSetlist(eventId: number, signal?: AbortSignal): Promise<LiveSetlist> {
  return requestJson<LiveSetlist>(`/api/live/events/${eventId}`, undefined, { signal });
}

/** Events saved on the server's computer for the offline hub. */
export function fetchOfflineCopies(signal?: AbortSignal): Promise<OfflineCopies> {
  return requestJson<OfflineCopies>("/api/live/offline", undefined, { signal });
}

/** Saves an event there with all its chord sheets. */
export function prepareOffline(eventId: number): Promise<OfflineCopy> {
  return requestJson<OfflineCopy>(`/api/live/events/${eventId}/offline`, postJson({}));
}

/** On the hub computer: sets up the prepared events in FreeShow, with the songs that it does not have. */
export function importIntoFreeShow(): Promise<FreeShowImport> {
  return requestJson<FreeShowImport>("/api/hub/freeshow/import", postJson({}));
}

/**
 * Sends a JSON POST and returns the binary response. `expectedType` is checked against the
 * Content-Type; `typeLabel` names the file type in the error message (e.g. "PDF").
 */
export async function postForFile(
  path: string,
  body: unknown,
  expectedType: string,
  typeLabel: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const response = await request(path, postJson(body), { signal });
  if (!response.ok) throw new Error(await readErrorMessage(response));
  const contentType = response.headers.get("Content-Type") ?? "";
  if (!contentType.includes(expectedType)) {
    throw new Error(getClientMessages().download.errors.wrongFileType(typeLabel));
  }
  return response.blob();
}

export function mergeSongs(req: MergeRequest, signal?: AbortSignal): Promise<Blob> {
  return postForFile("/api/songs/merge", req, "application/pdf", "PDF", signal);
}

export function exportSongBeamer(
  req: SongBeamerExportRequest,
  signal?: AbortSignal,
): Promise<Blob> {
  return postForFile("/api/songbeamer/export", req, "application/zip", "ZIP", signal);
}

/** Lets the browser save a blob under the given file name. */
export function saveFile(blob: Blob, filename: string): void {
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Firefox needs the object URL to stay alive briefly.
  setTimeout(() => window.URL.revokeObjectURL(objectUrl), 600);
}
