import { PDFDocument } from 'pdf-lib';
import type { ChurchToolsContext } from './auth';
import { HttpError } from './http';
import { displayName, downloadChurchToolsFile, resolveChurchToolsUrl, sanitizeFileName as sanitize } from './download';
import { knownFileVersion, readSongFile } from './serviceData';

export const MAX_FILES = 60;
/** All files of one PDF together; merging keeps them in memory. */
const MAX_TOTAL_BYTES = 200 * 1024 * 1024;
const DEFAULT_FILE_NAME = 'songs.pdf';

export function sanitizeFileName(input: unknown): string {
  return sanitize(input, '.pdf', DEFAULT_FILE_NAME);
}

/** Prefers the caller-provided display name (control characters stripped), falls back to the URL-derived one. */
const labelFor = (url: URL, provided?: string): string =>
  provided?.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() || displayName(url);

async function downloadPdf(jar: ChurchToolsContext['jar'], url: URL, name: string): Promise<Uint8Array> {
  const { bytes } = await downloadChurchToolsFile(jar, url, { name, accept: 'application/pdf,*/*' });
  // "%PDF" - anything else is most likely an HTML login/error page
  if (bytes.length < 4 || bytes[0] !== 0x25 || bytes[1] !== 0x50 || bytes[2] !== 0x44 || bytes[3] !== 0x46) {
    throw new HttpError(502, (m) => m.fileNotValidPdf(name));
  }
  return bytes;
}

// --- merge -----------------------------------------------------------------------

/**
 * Validates the URLs, reads the files one by one (from the cache, or with the user's session) and merges them in order.
 */
export async function mergePdfs({ jar, user }: Pick<ChurchToolsContext, 'jar' | 'user'>, fileUrls: string[], fileNames?: string[]): Promise<Uint8Array> {
  const urls = fileUrls.map(resolveChurchToolsUrl);
  const merged = await PDFDocument.create();
  let total = 0;

  for (const [index, url] of urls.entries()) {
    const name = labelFor(url, fileNames?.[index]);
    const download = () => downloadPdf(jar, url, name);
    const version = knownFileVersion(user.id, fileUrls[index]);
    const bytes = version === null ? await download() : await readSongFile(fileUrls[index], version, download);
    total += bytes.byteLength;
    if (total > MAX_TOTAL_BYTES) throw new HttpError(422, (m) => m.mergeTooLarge(MAX_TOTAL_BYTES / (1024 * 1024)));
    try {
      const source = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const pages = await merged.copyPages(source, source.getPageIndices());
      pages.forEach((page) => merged.addPage(page));
    } catch {
      throw new HttpError(422, (m) => m.pdfUnreadable(name));
    }
  }
  return merged.save();
}
