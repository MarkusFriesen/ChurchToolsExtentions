import type { LoginResponse } from '@/lib/types';
import { loadSessionUser } from '@/lib/server/auth';
import { createChurchToolsClient, getCtErrorMessage, getStatus, serializeJar } from '@/lib/server/churchtools';
import { HttpError, handleRoute, json, readJsonObject } from '@/lib/server/http';
import { getSession, setRemember } from '@/lib/server/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface CtLoginResult {
  status?: string;
  personId?: number;
}

function credential(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value || value.length > 200) throw new HttpError(400, `${field} is required`);
  return value;
}

export async function POST(request: Request): Promise<Response> {
  return handleRoute(async () => {
    const body = await readJsonObject(request);
    const username = credential(body.username, 'username');
    const password = credential(body.password, 'password');
    if (body.rememberMe !== undefined && typeof body.rememberMe !== 'boolean') throw new HttpError(400, 'rememberMe must be a boolean');
    const rememberMe = body.rememberMe === true;

    const { client, jar } = createChurchToolsClient();
    let result: CtLoginResult;
    try {
      result = await client.post<CtLoginResult>('/login', { username, password, rememberMe });
    } catch (err) {
      const status = getStatus(err);
      if (status === 429) throw new HttpError(429, 'Too many login attempts, please try again later');
      if (status !== undefined && status >= 400 && status < 500) {
        throw new HttpError(401, getCtErrorMessage(err) ?? 'Login failed');
      }
      throw err;
    }

    const session = await getSession();
    // never carry over state from an older session
    delete session.user;
    delete session.pendingTotp;
    setRemember(session, rememberMe);

    if (result?.status === 'totp' && typeof result.personId === 'number') {
      session.jar = serializeJar(jar);
      session.pendingTotp = { personId: result.personId, remember: rememberMe };
      await session.save();
      return json<LoginResponse>({ status: 'totp' });
    }
    if (result?.status !== 'success') throw new HttpError(401, 'Login failed');

    const user = await loadSessionUser(client);
    session.jar = serializeJar(jar);
    session.user = user;
    await session.save();
    return json<LoginResponse>({ status: 'success', user });
  });
}
