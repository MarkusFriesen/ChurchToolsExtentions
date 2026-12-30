import type { FreeShowImport } from '@/lib/liveTypes';
import { getFreeShowUrl, isHubMode } from '@/lib/server/config';
import { handleRoute, HttpError, json, requireJson, requireSameOrigin } from '@/lib/server/http';
import { FreeShowError } from '@/lib/server/hub/freeshow/client';
import { importEvents } from '@/lib/server/hub/freeshow/importSongs';
import { isLoopback } from '@/lib/server/hub/peer';
import { listUpcoming } from '@/lib/server/hub/snapshots';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The button on the hub page: makes a project in FreeShow for each prepared event, and the shows of songs it lacks. */
export async function POST(request: Request): Promise<Response> {
  return handleRoute(async () => {
    // like the hub page: no other device can use it
    if (!isHubMode() || !isLoopback(request.headers) || !getFreeShowUrl()) throw new HttpError(404, 'Not found');
    requireSameOrigin(request);
    requireJson(request);
    try {
      return json<FreeShowImport>(await importEvents(await listUpcoming()));
    } catch (err) {
      if (err instanceof FreeShowError) throw new HttpError(502, (m) => m.freeShowUnreachable);
      throw err;
    }
  });
}
