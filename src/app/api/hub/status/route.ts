import { isHubMode } from '@/lib/server/config';
import { HttpError, json } from '@/lib/server/http';
import { handleCrossOrigin, preflight, requireClickTrackPage } from '@/lib/server/hub/clickTrack';
import { listSnapshots } from '@/lib/server/hub/snapshots';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const METHODS = 'GET, OPTIONS';

/** For the ClickTrack page on the hub computer: that the hub is there, and which events are prepared. */
export async function GET(request: Request): Promise<Response> {
  return handleCrossOrigin(request, METHODS, async () => {
    if (!isHubMode()) throw new HttpError(404, 'Not found');
    requireClickTrackPage(request);
    return json({ ok: true, events: (await listSnapshots()).map((s) => s.setlist.event.id) });
  });
}

export async function OPTIONS(request: Request): Promise<Response> {
  if (!isHubMode()) return handleCrossOrigin(request, METHODS, async () => { throw new HttpError(404, 'Not found'); });
  return preflight(request, METHODS);
}
