/** Sending files to the browser: safe file names and the answer itself. */

const MAX_FILE_NAME_LENGTH = 120;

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
