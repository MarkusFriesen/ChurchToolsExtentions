import type { OfflineCopy } from '@/lib/liveTypes';
import { withChurchTools } from '@/lib/server/auth';
import { json, requireJson } from '@/lib/server/http';
import { prepareOffline } from '@/lib/server/hub/prepare';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Saves the event with its chord sheets on this computer, for the offline hub. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return withChurchTools(async (churchTools) => {
    requireJson(request);
    return json<OfflineCopy>(await prepareOffline(churchTools, parseEventId(id)));
  });
}
