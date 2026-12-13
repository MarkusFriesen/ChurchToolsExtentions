import type { SyncOverview } from '@/lib/syncTypes';
import { withChurchTools } from '@/lib/server/auth';
import { serializeJar } from '@/lib/server/churchtools';
import { HttpError, json, readJsonObject } from '@/lib/server/http';
import { requireSongAccess } from '@/lib/server/songs/access';
import { getOverview } from '@/lib/server/songs/files';
import { startSync } from '@/lib/server/songs/sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Store location, file counts, settings and the running / last synchronization. */
export async function GET(): Promise<Response> {
  return withChurchTools(async ({ client, user }) => {
    const permissions = await requireSongAccess(client, user);
    return json<SyncOverview>(await getOverview(permissions));
  });
}

/** Starts a synchronization (`kind: "sync"`, default) or only reloads the ChurchTools listing (`kind: "catalog"`). */
export async function POST(request: Request): Promise<Response> {
  return withChurchTools(async ({ client, jar, user }) => {
    const body = await readJsonObject(request);
    const kind = body.kind ?? 'sync';
    if (kind !== 'sync' && kind !== 'catalog') throw new HttpError(400, 'Ungültige Art der Synchronisierung');
    const permissions = await requireSongAccess(client, user, { fresh: true }); // an expired login fails here (-> login page)
    // the job gets a snapshot of the user's ChurchTools cookies (no password is involved)
    startSync(kind, serializeJar(jar), user);
    return json<SyncOverview>(await getOverview(permissions), 202);
  });
}
