import type { Song } from '@/lib/types';
import { withChurchTools } from '@/lib/server/auth';
import { getStatus } from '@/lib/server/churchtools';
import { HttpError, json } from '@/lib/server/http';
import { toSongs } from '@/lib/server/mappers';
import { readAgendaSongs, readEvent } from '@/lib/server/serviceData';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return withChurchTools(async (churchTools) => {
    const eventId = parseEventId(id);
    try {
      const songs = await readAgendaSongs(churchTools, eventId, await readEvent(churchTools, eventId));
      return json<Song[]>(toSongs(songs.value));
    } catch (err) {
      if (!(err instanceof HttpError) && getStatus(err) === 404) return json<Song[]>([]);
      throw err;
    }
  });
}
