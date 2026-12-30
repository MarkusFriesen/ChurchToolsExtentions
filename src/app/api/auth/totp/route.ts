import type { LoginResponse } from '@/lib/types';
import { beginAttempt } from '@/lib/server/attemptLimit';
import { loadSessionUser, requireChurchToolsAccess } from '@/lib/server/auth';
import { createChurchToolsClient, serializeJar } from '@/lib/server/churchtools';
import { getCtErrorMessage, getStatus } from '@/lib/server/errors';
import { HttpError, handleRoute, json, readJsonObject } from '@/lib/server/http';
import { getSession, setRemember } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Wrong codes per person in ten minutes; the login in progress is in a cookie and could be used again and again. */
const MAX_FAILED = 10;

export async function POST(request: Request): Promise<Response> {
  return handleRoute(async () => {
    await requireChurchToolsAccess();
    const body = await readJsonObject(request);
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    if (!/^\d{6,8}$/.test(code)) throw new HttpError(400, 'The code must consist of 6 to 8 digits');

    const session = await getSession();
    if (!session.pendingTotp || !session.jar) throw new HttpError(400, 'No two-factor login in progress');

    const { client, jar } = createChurchToolsClient(session.jar);
    const notFailed = beginAttempt(`totp:${session.pendingTotp.personId}`, MAX_FAILED);
    try {
      await client.post('/login/totp', { code, personId: session.pendingTotp.personId });
      notFailed();
    } catch (err) {
      const status = getStatus(err);
      if (status === undefined || status === 429 || status >= 500) notFailed();
      if (status === 429) throw new HttpError(429, 'Too many attempts, please try again later');
      if (status !== undefined && status >= 400 && status < 500) {
        throw new HttpError(401, getCtErrorMessage(err) ?? 'Invalid code');
      }
      throw err;
    }

    const user = await loadSessionUser(client);
    session.jar = serializeJar(jar);
    session.user = user;
    setRemember(session, session.pendingTotp.remember !== false);
    delete session.pendingTotp;
    await session.save();
    return json<LoginResponse>({ status: 'success', user });
  });
}
