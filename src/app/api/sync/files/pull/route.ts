import type { SongFileRow } from '@/lib/syncTypes';
import { withChurchTools } from '@/lib/server/auth';
import { json, readJsonObject } from '@/lib/server/http';
import { requireSongAccess } from '@/lib/server/songs/access';
import { pullFile } from '@/lib/server/songs/fileActions';
import { parseLocalName } from '@/lib/server/songs/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Downloads one file from ChurchTools into the store: `{ name }`. Returns the updated row. */
export async function POST(request: Request): Promise<Response> {
  return withChurchTools(async ({ client, jar, user }) => {
    const name = parseLocalName((await readJsonObject(request)).name);
    const permissions = await requireSongAccess(client, user);
    return json<SongFileRow | null>(await pullFile(client, jar, name, permissions));
  });
}
