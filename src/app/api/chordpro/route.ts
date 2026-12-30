import type { ChordProList } from '@/lib/chordProTypes';
import { json } from '@/lib/server/http';
import { withSource } from '@/lib/server/source';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The ChordPro files the user may edit: `?q=`. */
export async function GET(request: Request): Promise<Response> {
  return withSource(async (source) => {
    const q = (new URL(request.url).searchParams.get('q') ?? '').slice(0, 200);
    return json<ChordProList>(await source.listChordSheets(q));
  });
}
