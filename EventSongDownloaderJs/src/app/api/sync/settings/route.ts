import type { SyncSettings } from '@/lib/syncTypes';
import { withChurchTools } from '@/lib/server/auth';
import { json, readJsonObject } from '@/lib/server/http';
import { requireSongAccess } from '@/lib/server/songs/access';
import { normalizeExtensions, saveSettings } from '@/lib/server/songs/store';
import { assertNoSyncRunning } from '@/lib/server/songs/sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Saves the synchronization settings: `{ extensions: [".sng", ...] }`. */
export async function PUT(request: Request): Promise<Response> {
  return withChurchTools(async ({ client, user }) => {
    const body = await readJsonObject(request);
    const extensions = normalizeExtensions(body.extensions);
    await requireSongAccess(client, user);
    assertNoSyncRunning();
    return json<SyncSettings>(await saveSettings({ extensions }));
  });
}
