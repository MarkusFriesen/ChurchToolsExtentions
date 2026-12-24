import type { SongFileRow } from '@/lib/syncTypes';
import { withChurchTools } from '@/lib/server/auth';
import { json, readJsonObject } from '@/lib/server/http';
import { requireSongAccess } from '@/lib/server/songs/access';
import { pushFile } from '@/lib/server/songs/fileActions';
import { parseLocalName } from '@/lib/server/songs/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Uploads the local file to its ChurchTools arrangement, replacing the file there: `{ name }`. */
export async function POST(request: Request): Promise<Response> {
  return withChurchTools(async ({ client, user }) => {
    const name = parseLocalName((await readJsonObject(request)).name);
    const permissions = await requireSongAccess(client, user);
    return json<SongFileRow | null>(await pushFile(client, name, permissions));
  });
}
