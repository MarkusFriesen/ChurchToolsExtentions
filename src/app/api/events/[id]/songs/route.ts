import type { Song } from '@/lib/types';
import { json } from '@/lib/server/http';
import { withSource } from '@/lib/server/source';
import type { ServiceSong } from '@/lib/server/source/types';
import { parseEventId } from '@/lib/server/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Only what the download page needs. */
const toSong = ({ id, name, arrangements }: ServiceSong): Song => ({
  id,
  name,
  arrangements: arrangements.map((a) => ({
    id: a.id,
    name: a.name,
    files: a.files.map((f) => ({ name: f.name, filename: f.filename, fileUrl: f.fileUrl })),
  })),
});

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await ctx.params;
  return withSource(async (source) => {
    const songs = await source.getAgendaSongs(parseEventId(id));
    return json<Song[]>((songs?.value ?? []).map(toSong));
  });
}
