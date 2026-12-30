import { json } from '@/lib/server/http';
import { askLauncher, withSongsHub } from '@/lib/server/hub/launcher';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Turns Songs Hub off, with all its servers, right after the answer. */
export async function POST(request: Request): Promise<Response> {
  return withSongsHub(request, async () => json(await askLauncher({ ask: 'quit' })));
}
