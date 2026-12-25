import { headers } from 'next/headers';
import type { SessionUser } from '@/lib/types';
import { getMessages } from '@/i18n/server';
import { HttpError, handleRoute } from '../http';
import { getSession } from '../session';
import { isLoopback } from './peer';

/** The browser on the hub computer; other devices have random ids above this one. */
const COMPUTER_ID = 1;

/** Who asks, in hub mode: the hub computer itself or a device that has joined with the pairing code; else null. */
export async function getHubUser(): Promise<SessionUser | null> {
  if (isLoopback(await headers())) {
    return { id: COMPUTER_ID, firstName: (await getMessages()).server.hubComputer, lastName: '', hub: 'computer' };
  }
  const { hub, user } = await getSession();
  return hub && user ? { ...user, hub: 'device' } : null;
}

/** Wraps a route handler of the Live section in hub mode; 401 for a device that has not joined. */
export function withHubUser(handler: (user: SessionUser) => Promise<Response>): Promise<Response> {
  return handleRoute(async () => {
    const user = await getHubUser();
    if (!user) throw new HttpError(401, 'unauthenticated');
    return handler(user);
  });
}
