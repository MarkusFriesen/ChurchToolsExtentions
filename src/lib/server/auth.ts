import { headers } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import type { ChurchToolsClient } from '@churchtools/churchtools-client';
import type { CookieJar } from 'tough-cookie';
import type { IronSession } from 'iron-session';
import type { SessionUser } from '@/lib/types';
import { isHubMode } from './config';
import { createChurchToolsClient, fetchWhoAmI, serializeJar } from './churchtools';
import { getStatus } from './errors';
import { HttpError, handleRoute } from './http';
import { getHubVisitor, requireChurchToolsOnHub } from './hub/access';
import { getSession, type SessionData } from './session';

/**
 * Current user from the session cookie, or null (also when the server is misconfigured). Safe for server components.
 */
export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    if (isHubMode()) return await getHubVisitor();
    const session = await getSession();
    return session.jar && session.user ? session.user : null;
  } catch (err) {
    unstable_rethrow(err); // let Next's dynamic-rendering signals through
    console.error(`[auth] could not read session: ${err instanceof Error ? err.message : 'unknown error'}`);
    return null;
  }
}

/** Reads the logged-in ChurchTools user and maps it to the session user. Throws 401 if anonymous. */
export async function loadSessionUser(client: ChurchToolsClient): Promise<SessionUser> {
  const who = await fetchWhoAmI(client);
  if (typeof who.id !== 'number' || who.id <= 0) throw new HttpError(401, 'Login failed');
  return { id: who.id, firstName: who.firstName ?? '', lastName: who.lastName ?? '' };
}

/** Stores the jar in the session only when it changed (avoids needless Set-Cookie headers). */
export async function persistJar(session: IronSession<SessionData>, jar: CookieJar): Promise<void> {
  const serialized = serializeJar(jar);
  if (serialized === session.jar) return;
  session.jar = serialized;
  await session.save();
}

/** For everything that needs ChurchTools: in hub mode only the hub computer itself has it, all others get a 403. */
export async function requireChurchToolsAccess(): Promise<void> {
  if (isHubMode()) requireChurchToolsOnHub(await headers());
}

export interface ChurchToolsContext {
  client: ChurchToolsClient;
  jar: CookieJar;
  user: SessionUser;
}

/**
 * Wraps a route handler that needs a logged-in ChurchTools session: loads the session,
 * builds a per-request client, persists the refreshed jar and maps errors to responses.
 */
export function withChurchTools(handler: (ctx: ChurchToolsContext) => Promise<Response>): Promise<Response> {
  return handleRoute(async () => {
    await requireChurchToolsAccess();
    const session = await getSession();
    if (!session.jar || !session.user) throw new HttpError(401, 'unauthenticated');

    const { client, jar } = createChurchToolsClient(session.jar);
    try {
      const response = await handler({ client, jar, user: session.user });
      await persistJar(session, jar);
      return response;
    } catch (err) {
      if (getStatus(err) === 401) {
        session.destroy();
        throw new HttpError(401, 'unauthenticated');
      }
      throw err;
    }
  });
}
