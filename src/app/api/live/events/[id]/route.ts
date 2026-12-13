import type { LiveSetlist } from '@/lib/liveTypes';
import { withChurchTools } from '@/lib/server/auth';
import { json } from '@/lib/server/http';
import { loadLiveSongs, toLiveEvent } from '@/lib/server/live';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The event with its agenda songs in order, each with its ChordPro text. */
export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return withChurchTools(async ({ client, jar }) => {
    const eventId = parseEventId(id);
    const [rawEvent, songs] = await Promise.all([
      client.get<Record<string, unknown>>(`/events/${eventId}`).catch(() => ({ id: eventId })),
      loadLiveSongs(client, jar, eventId),
    ]);
    const { songs: _count, ...event } = toLiveEvent(rawEvent);
    void _count;
    return json<LiveSetlist>({ event: { ...event, id: eventId }, songs, fetchedAt: new Date().toISOString() });
  });
}
