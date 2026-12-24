import type { UploadResult } from '@/lib/syncTypes';
import { withChurchTools } from '@/lib/server/auth';
import { HttpError, json, requireSameOrigin } from '@/lib/server/http';
import { readLimited } from '@/lib/server/readLimited';
import { requireSongAccess } from '@/lib/server/songs/access';
import { MAX_UPLOAD_BYTES, uploadToStore } from '@/lib/server/songs/fileActions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** What the form adds to the file. */
const FORM_OVERHEAD_BYTES = 64 * 1024;

const tooLarge = () => new HttpError(413, (m) => m.uploadTooLarge(MAX_UPLOAD_BYTES / (1024 * 1024)));

/**
 * Saves a file from the browser into the store. `multipart/form-data` with `file` and an
 * optional `overwrite=true`; without it an existing file yields 409. Same-origin only (CSRF).
 */
export async function POST(request: Request): Promise<Response> {
  return withChurchTools(async ({ client, user }) => {
    requireSameOrigin(request);
    const contentType = request.headers.get('content-type') ?? '';
    if (!/^multipart\/form-data\s*;/i.test(contentType)) {
      throw new HttpError(415, 'Content-Type must be multipart/form-data');
    }
    const permissions = await requireSongAccess(client, user);
    // read with a limit first: a request without Content-Length could otherwise be of any size
    const body = await readLimited(request, MAX_UPLOAD_BYTES + FORM_OVERHEAD_BYTES);
    if (!body) throw tooLarge();

    let form: FormData;
    try {
      form = await new Response(body, { headers: { 'Content-Type': contentType } }).formData();
    } catch {
      throw new HttpError(400, (m) => m.invalidFormData);
    }
    const file = form.get('file');
    if (!(file instanceof File)) throw new HttpError(400, (m) => m.noFileSent);
    if (file.size > MAX_UPLOAD_BYTES) throw tooLarge();
    const overwrite = form.get('overwrite') === 'true';
    const result = await uploadToStore(file.name, new Uint8Array(await file.arrayBuffer()), overwrite, permissions);
    return json<UploadResult>(result, result.replaced ? 200 : 201);
  });
}
