import { getCueSecret, getHubCueOrigins, isHubMode } from '@/lib/server/config';
import { HttpError, readJsonObject } from '@/lib/server/http';
import { handleCrossOrigin, noteCue, preflight, requireClickTrackPage } from '@/lib/server/hub/clickTrack';
import { forwardCue } from '@/lib/server/hub/freeshow/forward';
import { readSnapshot } from '@/lib/server/hub/snapshots';
import { parseCue, requireCueSecret } from '@/lib/server/liveCue';
import { publishCue } from '@/lib/server/liveSync';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_CUE_BYTES = 16 * 1024;
const METHODS = 'POST, OPTIONS';

/** The hub also takes cues without a secret, from the ClickTrack page on its own computer. */
const takesPages = () => isHubMode() && getHubCueOrigins().length > 0;

/**
 * ClickTrack says which section of a song starts when (LiveCue); the devices in the event's room get it as `cue`. No
 * login: ClickTrack's server knows CLICKTRACK_CUE_SECRET; in hub mode, a request without a secret may come from a page
 * of HUB_CUE_ORIGINS on the hub computer. With neither variable the route does not exist.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return handleCrossOrigin(request, METHODS, async () => {
    const fromPage = takesPages() && !request.headers.has('authorization');
    if (fromPage) {
      requireClickTrackPage(request);
      if (!(await readSnapshot(parseEventId(id)))) throw new HttpError(404, (m) => m.eventNotPrepared);
    } else {
      const secret = getCueSecret();
      if (!secret) throw takesPages() ? new HttpError(401, 'Wrong secret') : new HttpError(404, 'Not found');
      requireCueSecret(request, secret);
    }
    const eventId = parseEventId(id);
    // the hub keeps the cue of a prepared event even if no device listens yet
    const keep = fromPage || (isHubMode() && (await readSnapshot(eventId)) !== null);
    const cue = parseCue(await readJsonObject(request, MAX_CUE_BYTES));
    publishCue(eventId, cue, keep, keep ? (stop) => forwardCue(eventId, stop) : undefined);
    if (isHubMode()) noteCue();
    if (keep) forwardCue(eventId, cue);
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  });
}

export async function OPTIONS(request: Request): Promise<Response> {
  // as Next.js answers for a route without this function
  if (!takesPages()) return new Response(null, { status: 204, headers: { Allow: 'OPTIONS, POST' } });
  return preflight(request, METHODS);
}
