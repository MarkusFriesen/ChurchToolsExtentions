import { getCueSecret } from '@/lib/server/config';
import { HttpError, handleRoute, readJsonObject } from '@/lib/server/http';
import { parseCue, requireCueSecret } from '@/lib/server/liveCue';
import { publishCue } from '@/lib/server/liveSync';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_CUE_BYTES = 16 * 1024;

/**
 * ClickTrack's server says which section of a song starts when (LiveCue); the devices in the event's room get it as
 * `cue`. No login: only for whoever knows CLICKTRACK_CUE_SECRET. Without that variable the route does not exist.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return handleRoute(async () => {
    const secret = getCueSecret();
    if (!secret) throw new HttpError(404, 'Not found');
    requireCueSecret(request, secret);
    publishCue(parseEventId(id), parseCue(await readJsonObject(request, MAX_CUE_BYTES)));
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  });
}
