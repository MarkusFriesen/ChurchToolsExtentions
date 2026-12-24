import type { SyncOverview } from '@/lib/syncTypes';
import { withChurchTools } from '@/lib/server/auth';
import { json, readJsonObject } from '@/lib/server/http';
import { requireSongAccess } from '@/lib/server/songs/access';
import { getOverview } from '@/lib/server/songs/fileView';
import { cancelSync } from '@/lib/server/songs/sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Asks the running job to stop (running downloads finish first). */
export async function POST(request: Request): Promise<Response> {
  return withChurchTools(async ({ client, user }) => {
    await readJsonObject(request);
    const permissions = await requireSongAccess(client, user);
    cancelSync();
    return json<SyncOverview>(await getOverview(permissions));
  });
}
