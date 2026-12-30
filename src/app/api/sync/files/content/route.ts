import { withChurchTools } from '@/lib/server/auth';
import { fileResponse } from '@/lib/server/attachment';
import { readJsonObject } from '@/lib/server/http';
import { requireSongAccess } from '@/lib/server/songs/access';
import { assertCanDownload } from '@/lib/server/songs/fileActions';
import { parseLocalName, readSongFile } from '@/lib/server/songs/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Sends a file of the store to the browser as attachment: `{ name }`. */
export async function POST(request: Request): Promise<Response> {
  return withChurchTools(async ({ client, user }) => {
    const name = parseLocalName((await readJsonObject(request)).name);
    await assertCanDownload(name, await requireSongAccess(client, user));
    return fileResponse(await readSongFile(name), 'application/octet-stream', name);
  });
}
