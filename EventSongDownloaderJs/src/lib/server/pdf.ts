import { PDFDocument } from 'pdf-lib';
import type { CookieJar } from 'tough-cookie';
import { HttpError } from './http';
import { displayName, downloadChurchToolsFile, resolveChurchToolsUrl, sanitizeFileName as sanitize } from './download';

export const MAX_FILES = 60;
const DEFAULT_FILE_NAME = 'songs.pdf';

export function sanitizeFileName(input: unknown): string {
  return sanitize(input, '.pdf', DEFAULT_FILE_NAME);
}

/** Prefers the caller-provided display name (control characters stripped), falls back to the URL-derived one. */
const labelFor = (url: URL, provided?: string): string =>
  provided?.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() || displayName(url);

async function downloadPdf(jar: CookieJar, url: URL, name: string): Promise<Uint8Array> {
  const { bytes } = await downloadChurchToolsFile(jar, url, { name, accept: 'application/pdf,*/*' });
  // "%PDF" - anything else is most likely an HTML login/error page
  if (bytes.length < 4 || bytes[0] !== 0x25 || bytes[1] !== 0x50 || bytes[2] !== 0x44 || bytes[3] !== 0x46) {
    throw new HttpError(502, `Die Datei "${name}" ist kein gültiges PDF (Sitzung abgelaufen?)`);
  }
  return bytes;
}

// --- merge -----------------------------------------------------------------------

/** Validates the URLs, downloads the files sequentially with the user's session and merges them in order. */
export async function mergePdfs(jar: CookieJar, fileUrls: string[], fileNames?: string[]): Promise<Uint8Array> {
  const urls = fileUrls.map(resolveChurchToolsUrl);
  const merged = await PDFDocument.create();

  for (const [index, url] of urls.entries()) {
    const name = labelFor(url, fileNames?.[index]);
    const bytes = await downloadPdf(jar, url, name);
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
