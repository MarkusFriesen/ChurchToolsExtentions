import { PDFDocument } from 'pdf-lib';
import type { CookieJar } from 'tough-cookie';
import { getConfig } from './config';
import { HttpError } from './http';

export const MAX_FILES = 60;
const MAX_URL_LENGTH = 2000;
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 30_000;
const MAX_REDIRECTS = 3;
const DEFAULT_FILE_NAME = 'songs.pdf';
const MAX_FILE_NAME_LENGTH = 120;

// --- file name ------------------------------------------------------------------

export function sanitizeFileName(input: unknown): string {
  if (typeof input !== 'string') return DEFAULT_FILE_NAME;
  const base = input
    .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\.pdf$/i, '')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, MAX_FILE_NAME_LENGTH - '.pdf'.length)
    .trim();
  return base ? `${base}.pdf` : DEFAULT_FILE_NAME;
}

/** Content-Disposition value with an ASCII fallback and an RFC 5987 encoded UTF-8 name. */
export function contentDisposition(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
  const encoded = encodeURIComponent(fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

// --- url validation --------------------------------------------------------------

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

const displayName = (url: URL): string => url.searchParams.get('filename') || url.href;

/** Prefers the caller-provided display name (control characters stripped), falls back to the URL-derived one. */
const labelFor = (url: URL, provided?: string): string =>
  provided?.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() || displayName(url);

// --- download --------------------------------------------------------------------

async function readLimited(response: Response, name: string): Promise<Uint8Array> {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_FILE_BYTES) {
    throw new HttpError(422, `Die Datei "${name}" ist zu groß (max. 50 MB)`);
  }
  if (!response.body) return new Uint8Array(await response.arrayBuffer());

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_FILE_BYTES) {
      await reader.cancel();
      throw new HttpError(422, `Die Datei "${name}" ist zu groß (max. 50 MB)`);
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

async function downloadFile(jar: CookieJar, start: URL, name: string): Promise<Uint8Array> {
  const signal = AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS);
  let url = start;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { Cookie: await jar.getCookieString(url.href), Accept: 'application/pdf,*/*' },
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

    let bytes: Uint8Array;
    try {
      bytes = await readLimited(response, name);
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(502, `Das Laden von "${name}" ist fehlgeschlagen oder hat zu lange gedauert`);
    }
    // "%PDF" - anything else is most likely an HTML login/error page
    if (bytes.length < 4 || bytes[0] !== 0x25 || bytes[1] !== 0x50 || bytes[2] !== 0x44 || bytes[3] !== 0x46) {
      throw new HttpError(502, `Die Datei "${name}" ist kein gültiges PDF (Sitzung abgelaufen?)`);
    }
    return bytes;
  }
  throw new HttpError(502, `Die Datei "${name}" wurde zu oft umgeleitet`);
}

// --- merge -----------------------------------------------------------------------

/** Validates the URLs, downloads the files sequentially with the user's session and merges them in order. */
export async function mergePdfs(jar: CookieJar, fileUrls: string[], fileNames?: string[]): Promise<Uint8Array> {
  const urls = fileUrls.map(resolveChurchToolsUrl);
  const merged = await PDFDocument.create();

  for (const [index, url] of urls.entries()) {
    const name = labelFor(url, fileNames?.[index]);
    const bytes = await downloadFile(jar, url, name);
    try {
      const source = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const pages = await merged.copyPages(source, source.getPageIndices());
      pages.forEach((page) => merged.addPage(page));
    } catch {
      throw new HttpError(422, `Das PDF "${name}" konnte nicht gelesen werden`);
    }
  }
  return merged.save();
}
