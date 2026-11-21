import type { UploadResult } from '@/lib/syncTypes';
import { withChurchTools } from '@/lib/server/auth';
import { HttpError, json } from '@/lib/server/http';
import { requireSameOrigin, requireSongAccess } from '@/lib/server/songs/access';
import { MAX_UPLOAD_BYTES, uploadToStore } from '@/lib/server/songs/files';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Saves a file from the browser into the store. `multipart/form-data` with `file` and an
 * optional `overwrite=true`; without it an existing file yields 409. Same-origin only (CSRF).
 */
export async function POST(request: Request): Promise<Response> {
  return withChurchTools(async ({ client, user }) => {
    requireSameOrigin(request);
    if (!/^multipart\/form-data\s*;/i.test(request.headers.get('content-type') ?? '')) {
      throw new HttpError(415, 'Content-Type must be multipart/form-data');
    }
    const declared = Number(request.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > MAX_UPLOAD_BYTES + 64 * 1024) {
      throw new HttpError(413, `Die Datei ist zu groß (max. ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB)`);
    }
    const permissions = await requireSongAccess(client, user);

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new HttpError(400, 'Ungültige Formulardaten');
    }
    const file = form.get('file');
    if (!(file instanceof File)) throw new HttpError(400, 'Es wurde keine Datei gesendet');
    if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(413, `Die Datei ist zu groß (max. ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB)`);
    const overwrite = form.get('overwrite') === 'true';
    const result = await uploadToStore(file.name, new Uint8Array(await file.arrayBuffer()), overwrite, permissions);
    return json<UploadResult>(result, result.replaced ? 200 : 201);
  });
}
