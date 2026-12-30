import type { OfflineCopy } from '@/lib/liveTypes';
import { json, requireJson } from '@/lib/server/http';
import { prepareOffline } from '@/lib/server/hub/prepare';
import { withSource } from '@/lib/server/source';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Saves the event with its chord sheets on this computer, for the offline hub. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return withSource(async (source) => {
    requireJson(request);
    return json<OfflineCopy>(await prepareOffline(source, parseEventId(id)));
  });
}
