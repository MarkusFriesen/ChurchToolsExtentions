import type { MergeRequest } from '@/lib/types';
import { withChurchTools } from '@/lib/server/auth';
import { HttpError, readJsonObject } from '@/lib/server/http';
import { MAX_FILES, contentDisposition, mergePdfs, sanitizeFileName } from '@/lib/server/pdf';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_DISPLAY_NAME_LENGTH = 200;

function parseMergeRequest(body: Record<string, unknown>): MergeRequest {
  const { fileUrls, fileNames, fileName } = body;
  if (!Array.isArray(fileUrls) || fileUrls.length < 1 || fileUrls.length > MAX_FILES || !fileUrls.every((u) => typeof u === 'string')) {
    throw new HttpError(400, `Es müssen 1 bis ${MAX_FILES} Dateien ausgewählt sein`);
  }
  if (
    fileNames !== undefined &&
    (!Array.isArray(fileNames) ||
      fileNames.length !== fileUrls.length ||
      !fileNames.every((n) => typeof n === 'string' && n.trim().length <= MAX_DISPLAY_NAME_LENGTH))
  ) {
    throw new HttpError(400, 'Ungültige Dateinamen');
  }
  if (fileName !== undefined && typeof fileName !== 'string') throw new HttpError(400, 'Ungültiger Dateiname');
  return { fileUrls: fileUrls as string[], fileNames: fileNames as string[] | undefined, fileName };
}

export async function POST(request: Request): Promise<Response> {
  return withChurchTools(async ({ jar }) => {
    const { fileUrls, fileNames, fileName } = parseMergeRequest(await readJsonObject(request));
    const bytes = await mergePdfs(jar, fileUrls, fileNames);
    return new Response(Buffer.from(bytes), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': contentDisposition(sanitizeFileName(fileName)),
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'no-store',
      },
    });
  });
}
