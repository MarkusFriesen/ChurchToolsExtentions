import { CUE_LIMITS } from '@/lib/pageCue';
import { getCueSecret } from '@/lib/server/config';
import { HttpError, handleRoute, readJsonObject } from '@/lib/server/http';
import { parseCue, requireCueSecret } from '@/lib/server/liveCue';
import { publishCue } from '@/lib/server/liveSync';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';


/**
 * ClickTrack's server says which section of a song starts when (LiveCue); the devices in the event's room get it as
 * `cue`. No login: only for whoever knows CLICKTRACK_CUE_SECRET. Without that variable the route does not exist. 204
 * also when the cue is dropped (publishCue): ClickTrack has nothing to do about it.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return handleRoute(async () => {
    const secret = getCueSecret();
    if (!secret) throw new HttpError(404, 'Not found');
    requireCueSecret(request, secret);
    const eventId = parseEventId(id);
    const { cue, sender } = parseCue(await readJsonObject(request, CUE_LIMITS.bytes));
    publishCue(eventId, cue, sender);
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  });
}
