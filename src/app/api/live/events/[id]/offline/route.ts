import type { OfflineCopy } from '@/lib/liveTypes';
import { withChurchTools } from '@/lib/server/auth';
import { json, requireJson } from '@/lib/server/http';
import { bringClickTracks } from '@/lib/server/hub/bringClickTracks';
import { prepareOffline } from '@/lib/server/hub/prepare';
import { churchToolsSource } from '@/lib/server/source/churchtools/source';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Saves the event with its chord sheets on this computer, for the offline hub, and brings its click tracks along. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return withChurchTools(async (ctx) => {
    requireJson(request);
    const eventId = parseEventId(id);
    const copy = await prepareOffline(churchToolsSource(ctx), eventId);
    return json<OfflineCopy>({ ...copy, tracks: await bringClickTracks(ctx.jar, eventId) });
  });
}
