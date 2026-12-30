import { getHubClickTrackUrl, isHubMode } from '@/lib/server/config';
import { HttpError, json } from '@/lib/server/http';
import { handleCrossOrigin, preflight, requireClickTrackPage } from '@/lib/server/hub/clickTrack';
import { freeShowStatus } from '@/lib/server/hub/freeshow/status';
import { listSnapshots, listUpcoming } from '@/lib/server/hub/snapshots';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const METHODS = 'GET, OPTIONS';

/**
 * For the ClickTrack page on the hub computer: that the hub is there, which events are prepared, FreeShow, and
 * where ClickTrack for the phone of the Music Director runs here (it takes the click tracks of a service).
 */
export async function GET(request: Request): Promise<Response> {
  return handleCrossOrigin(request, METHODS, async () => {
    if (!isHubMode()) throw new HttpError(404, 'Not found');
    requireClickTrackPage(request);
    const [all, freeShow] = await Promise.all([listSnapshots(), listUpcoming().then(freeShowStatus)]);
    const clickTrack = getHubClickTrackUrl() ?? undefined;
    return json({ ok: true, events: all.map((s) => s.setlist.event.id), freeShow, clickTrack });
  });
}

export async function OPTIONS(request: Request): Promise<Response> {
  if (!isHubMode()) return handleCrossOrigin(request, METHODS, async () => { throw new HttpError(404, 'Not found'); });
  return preflight(request, METHODS);
}
