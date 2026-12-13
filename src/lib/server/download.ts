import type { CookieJar } from 'tough-cookie';
import { getConfig } from './config';
import { HttpError } from './http';

/**
 * Shared helpers for downloading files from the configured ChurchTools instance with the
 * user's own session (cookie jar) and for sending files back to the browser.
 */

export const DEFAULT_MAX_FILE_BYTES = 50 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_URL_LENGTH = 2000;
const MAX_REDIRECTS = 3;
const MAX_FILE_NAME_LENGTH = 120;

// --- file names -------------------------------------------------------------------

/**
 * Turns user/ChurchTools provided text into a safe file name with the given extension
 * (e.g. `.pdf`, `.zip`). Falls back to `fallback` when nothing usable is left.
 */
export function sanitizeFileName(input: unknown, extension: string, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const ext = extension.toLowerCase();
  const extPattern = new RegExp(`${ext.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  const base = input
    .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(extPattern, '')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, MAX_FILE_NAME_LENGTH - ext.length)
    .trim();
  return base ? `${base}${ext}` : fallback;
}

/** Content-Disposition value with an ASCII fallback and an RFC 5987 encoded UTF-8 name. */
export function contentDisposition(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
  const encoded = encodeURIComponent(fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/** A binary attachment response (never cached). */
export function fileResponse(bytes: Uint8Array, contentType: string, fileName: string): Response {
  return new Response(Buffer.from(bytes), {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': contentDisposition(fileName),
      'Content-Length': String(bytes.byteLength),
      'Cache-Control': 'no-store',
    },
  });
}

// --- url validation ----------------------------------------------------------------

/** Resolves a (possibly relative) URL and ensures it points at the configured ChurchTools origin. */
export function resolveChurchToolsUrl(raw: unknown): URL {
  const { churchToolsUrl, churchToolsOrigin } = getConfig();
  if (typeof raw !== 'string' || !raw.trim() || raw.length > MAX_URL_LENGTH) {
    throw new HttpError(400, 'Ungültige Datei-URL');
  }
  let url: URL;
  try {
    url = new URL(raw.trim(), `${churchToolsUrl}/`);
  } catch {
    throw new HttpError(400, 'Ungültige Datei-URL');
  }
  if (url.origin !== churchToolsOrigin || url.username || url.password) {
    throw new HttpError(400, 'Die Datei-URL muss auf die ChurchTools-Instanz zeigen');
  }
  return url;
}

/** File name ChurchTools puts into its download URLs, or the URL itself. */
export const displayName = (url: URL): string => url.searchParams.get('filename') || url.href;

// --- download ----------------------------------------------------------------------

export interface DownloadOptions {
  /** Human readable name, used in the (German) error messages. */
  name: string;
  /** Accept header sent to ChurchTools. */
  accept?: string;
  /** Size limit in bytes (default 50 MB). */
  maxBytes?: number;
  /** Timeout for the whole download incl. redirects (default 30 s). */
  timeoutMs?: number;
}

export interface DownloadedFile {
  bytes: Uint8Array;
  /** Lower-cased media type without parameters ('' if ChurchTools sent none). */
  contentType: string;
}

const formatMb = (bytes: number): string => `${Math.round(bytes / (1024 * 1024))} MB`;

async function readLimited(response: Response, name: string, maxBytes: number): Promise<Uint8Array> {
  const tooLarge = () => new HttpError(422, `Die Datei "${name}" ist zu groß (max. ${formatMb(maxBytes)})`);
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) throw tooLarge();
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) throw tooLarge();
    return bytes;
  }

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks, size);
}

async function storeCookies(jar: CookieJar, response: Response, url: URL): Promise<void> {
  for (const cookie of response.headers.getSetCookie()) {
    await jar.setCookie(cookie, url.href, { ignoreError: true });
  }
}

const looksLikeLogin = (url: URL): boolean => /login/i.test(url.pathname + url.search);

/**
 * Downloads a file from the ChurchTools instance with the user's cookies. Redirects are
 * followed manually and must stay on the ChurchTools origin; a redirect to a login page or
 * a 401 is reported as `HttpError(401, 'unauthenticated')`. The URL must already be validated
 * with {@link resolveChurchToolsUrl}.
 */
export async function downloadChurchToolsFile(jar: CookieJar, start: URL, options: DownloadOptions): Promise<DownloadedFile> {
  const { name, accept = '*/*', maxBytes = DEFAULT_MAX_FILE_BYTES, timeoutMs = DEFAULT_TIMEOUT_MS } = options;
  const signal = AbortSignal.timeout(timeoutMs);
  let url = start;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Cookie: await jar.getCookieString(url.href), Accept: accept },
        redirect: 'manual',
        cache: 'no-store',
        signal,
      });
    } catch (err) {
      const timedOut = err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      throw new HttpError(502, timedOut ? `Zeitüberschreitung beim Laden von "${name}"` : `Die Datei "${name}" konnte nicht geladen werden`);
    }
    await storeCookies(jar, response, url);

    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      const location = response.headers.get('location');
      let next: URL | undefined;
      try {
        next = location ? new URL(location, url) : undefined;
      } catch {
        next = undefined;
      }
      if (!next || next.origin !== getConfig().churchToolsOrigin) {
        throw new HttpError(502, `Die Datei "${name}" wurde an einen unerwarteten Ort umgeleitet`);
      }
      if (looksLikeLogin(next)) throw new HttpError(401, 'unauthenticated');
      url = next;
      continue;
    }

    if (response.status === 401) {
      await response.body?.cancel();
      throw new HttpError(401, 'unauthenticated');
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new HttpError(502, `Die Datei "${name}" konnte nicht geladen werden (ChurchTools-Status ${response.status})`);
    }

    const contentType = (response.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    try {
      return { bytes: await readLimited(response, name, maxBytes), contentType };
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(502, `Das Laden von "${name}" ist fehlgeschlagen oder hat zu lange gedauert`);
    }
  }
  throw new HttpError(502, `Die Datei "${name}" wurde zu oft umgeleitet`);
}
