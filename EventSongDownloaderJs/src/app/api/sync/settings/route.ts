import type { SyncSettings } from '@/lib/syncTypes';
import { withChurchTools } from '@/lib/server/auth';
import { json, readJsonObject } from '@/lib/server/http';
import { HttpError } from '@/lib/server/http';
import { canUploadToStore, requireSongAccess } from '@/lib/server/songs/access';
import { normalizeExtensions, saveSettings } from '@/lib/server/songs/store';
import { assertNoSyncRunning } from '@/lib/server/songs/sync';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Saves the synchronization settings: `{ extensions: [".sng", ...] }`. They change the shared
 * store for everybody, so they need the ChurchTools edit right for at least one song category.
 */
export async function PUT(request: Request): Promise<Response> {
  return withChurchTools(async ({ client, user }) => {
    const body = await readJsonObject(request);
    const extensions = normalizeExtensions(body.extensions);
    if (!canUploadToStore(await requireSongAccess(client, user))) {
      throw new HttpError(403, 'Die Dateitypen darf nur ändern, wer in ChurchTools Liederkategorien bearbeiten darf.');
    }
    assertNoSyncRunning();
    return json<SyncSettings>(await saveSettings({ extensions }));
  });
}
