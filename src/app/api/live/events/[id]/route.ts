import type { LiveSetlist } from '@/lib/liveTypes';
import { withChurchTools } from '@/lib/server/auth';
import { getStatus } from '@/lib/server/churchtools';
import { json } from '@/lib/server/http';
import { loadLiveSongs, toLiveEvent } from '@/lib/server/live';
import { readEvent } from '@/lib/server/serviceData';
import { requireSongAccess } from '@/lib/server/songs/access';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The event with its agenda songs in order, each with its ChordPro text. */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return withChurchTools(async (churchTools) => {
    const eventId = parseEventId(id);
    // only decides whether the song view offers the editor: the songs are shown without it, too
    const permissions = await requireSongAccess(churchTools.client, churchTools.user).catch((err: unknown) => {
      if (getStatus(err) === 401) throw err;
      return null;
    });
    const rawEvent = await readEvent(churchTools, eventId);
    const { songs, at } = await loadLiveSongs(churchTools, eventId, rawEvent, permissions);
    const { songs: _count, ...event } = toLiveEvent(rawEvent ?? {});
    void _count;
    return json<LiveSetlist>({ event: { ...event, id: eventId }, songs, fetchedAt: new Date(at).toISOString() });
  });
}
