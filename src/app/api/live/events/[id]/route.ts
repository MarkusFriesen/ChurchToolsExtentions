import type { LiveSetlist } from '@/lib/liveTypes';
import { getStatus } from '@/lib/server/errors';
import { json } from '@/lib/server/http';
import { loadLiveSongs } from '@/lib/server/live';
import { withSource } from '@/lib/server/source';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The event with its agenda songs in order, each with its ChordPro text. */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return withSource(async (source) => {
    const eventId = parseEventId(id);
    // only decides whether the song view offers the editor: the songs are shown without it, too
    const permissions = await source.songPermissions().catch((err: unknown) => {
      if (getStatus(err) === 401) throw err;
      return null;
    });
    const service = (await source.getService(eventId)) ?? { name: '', startDate: '', endDate: '' };
    const { songs, at } = await loadLiveSongs(source, eventId, permissions);
    return json<LiveSetlist>({ event: { ...service, id: eventId }, songs, fetchedAt: new Date(at).toISOString() });
  });
}
