import type { ChordProList } from '@/lib/chordProTypes';
import { withChurchTools } from '@/lib/server/auth';
import { json } from '@/lib/server/http';
import { requireSongAccess } from '@/lib/server/songs/access';
import { listChordProFiles } from '@/lib/server/songs/chordpro';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The ChordPro files the user may edit: `?q=`. */
export async function GET(request: Request): Promise<Response> {
  return withChurchTools(async ({ client, user }) => {
    const q = (new URL(request.url).searchParams.get('q') ?? '').slice(0, 200);
    return json<ChordProList>(await listChordProFiles(q, await requireSongAccess(client, user)));
  });
}
