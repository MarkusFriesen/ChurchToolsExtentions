import { PDFDocument } from 'pdf-lib';
import { sanitizeFileName as sanitize } from './attachment';
import { HttpError } from './http';
import type { ChurchSource } from './source/types';

export const MAX_FILES = 60;
/** All files of one PDF together; merging keeps them in memory. */
const MAX_TOTAL_BYTES = 200 * 1024 * 1024;
const DEFAULT_FILE_NAME = 'songs.pdf';

export function sanitizeFileName(input: unknown): string {
  return sanitize(input, '.pdf', DEFAULT_FILE_NAME);
}

/** Prefers the caller-provided display name (control characters stripped), falls back to the source's. */
const labelFor = (fileName: string, provided?: string): string =>
  provided?.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim() || fileName;

/** "%PDF" - anything else is most likely an HTML login/error page. */
const requirePdf = (name: string) => (bytes: Uint8Array) => {
  if (bytes.length < 4 || bytes[0] !== 0x25 || bytes[1] !== 0x50 || bytes[2] !== 0x44 || bytes[3] !== 0x46) {
    throw new HttpError(502, (m) => m.fileNotValidPdf(name));
  }
};

// --- merge -----------------------------------------------------------------------

/**
 * Validates the URLs, reads the files one by one from the source and merges them in order.
 */
export async function mergePdfs(source: ChurchSource, fileUrls: string[], fileNames?: string[]): Promise<Uint8Array> {
  const names = fileUrls.map((url) => source.fileName(url));
  const merged = await PDFDocument.create();
  let total = 0;

  for (const [index, fileUrl] of fileUrls.entries()) {
    const name = labelFor(names[index], fileNames?.[index]);
    const bytes = await source.readFile({ name, fileUrl }, { accept: 'application/pdf,*/*', check: requirePdf(name) });
    total += bytes.byteLength;
    if (total > MAX_TOTAL_BYTES) throw new HttpError(422, (m) => m.mergeTooLarge(MAX_TOTAL_BYTES / (1024 * 1024)));
    try {
      const file = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const pages = await merged.copyPages(file, file.getPageIndices());
      pages.forEach((page) => merged.addPage(page));
    } catch {
      throw new HttpError(422, (m) => m.pdfUnreadable(name));
    }
  }
  return merged.save();
}
