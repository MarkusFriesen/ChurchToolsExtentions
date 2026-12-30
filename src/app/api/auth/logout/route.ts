import { requireChurchToolsAccess } from '@/lib/server/auth';
import { createChurchToolsClient } from '@/lib/server/churchtools';
import { handleRoute, requireSameOrigin } from '@/lib/server/http';
import { getSession } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  return handleRoute(async () => {
    requireSameOrigin(request); // another site must not log the user out
    const session = await getSession();
    const serializedJar = session.jar;
    // in the hub only its computer has a ChurchTools session to end
    if (serializedJar) await requireChurchToolsAccess();
    session.destroy();

    if (serializedJar) {
      // Best effort: also end the session on the ChurchTools side.
      try {
        const { client } = createChurchToolsClient(serializedJar);
        client.setRequestTimeout(3000);
        await client.post('/logout', {});
      } catch {
        // ignore - the local session is gone either way
      }
    }
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  });
}
