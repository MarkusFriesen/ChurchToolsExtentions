import { randomInt } from 'node:crypto';
import { getMessages } from '@/i18n/server';
import { safeReturnPath } from '@/lib/returnPath';
import { beginAttempt } from '@/lib/server/attemptLimit';
import { isHubMode } from '@/lib/server/config';
import { HttpError, handleRoute } from '@/lib/server/http';
import { isPairingCode } from '@/lib/server/hub/pairing';
import { peerAddress } from '@/lib/server/hub/peer';
import { getSession, setRemember } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Wrong codes per device in ten minutes. */
const MAX_FAILED = 20;

/** A relative address: the server does not know under which one the device reached it. */
const goTo = (path: string) => new Response(null, { status: 303, headers: { Location: path, 'Cache-Control': 'no-store' } });

/** Joins the offline hub: `?code=` from the QR code or the form of the login page, `&next=` the page to open then. */
export async function GET(request: Request): Promise<Response> {
  return handleRoute(async () => {
    if (!isHubMode()) throw new HttpError(404, 'Not found');
    const params = new URL(request.url).searchParams;
    const next = safeReturnPath(params.get('next') ?? '/live');
    const refused = (problem: string) => goTo(`/login?${new URLSearchParams({ problem, next })}`);

    let notFailed: () => void;
    try {
      notFailed = beginAttempt(`hub:${peerAddress(request.headers)}`, MAX_FAILED);
    } catch {
      return refused('attempts');
    }
    if (!isPairingCode(params.get('code') ?? '')) return refused('code');
    notFailed();

    const session = await getSession();
    if (!session.hub) {
      // a ChurchTools login of the same address does not count here, and must not stay in the cookie
      delete session.jar;
      delete session.pendingTotp;
      session.hub = true;
      const id = randomInt(1000, 2 ** 31);
      session.user = { id, firstName: (await getMessages()).server.hubDevice((id % 99) + 1), lastName: '' };
    }
    setRemember(session, true);
    await session.save();
    return goTo(next);
  });
}
