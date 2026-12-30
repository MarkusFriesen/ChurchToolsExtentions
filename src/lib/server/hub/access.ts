// Who may do what in hub mode. The devices see the prepared events and nothing else. The browser on the hub computer
// itself may also sign in to ChurchTools; the gate for that is requireChurchToolsAccess in ../auth.ts.

import { headers } from 'next/headers';
import type { SessionUser } from '@/lib/types';
import { getMessages } from '@/i18n/server';
import { hasChurchTools, isHubMode } from '../config';
import { HttpError, handleRoute, isOwnPage } from '../http';
import { getSession } from '../session';
import { hasLauncher } from './launcher';
import { isLoopback } from './peer';

/** The browser on the hub computer; other devices have random ids above this one. */
const COMPUTER_ID = 1;

/** A browser on the hub computer itself, by its connection and the name in its address bar. */
export const isHubComputer = async (): Promise<boolean> => isHubMode() && isLoopback(await headers());

/**
 * Throws in hub mode unless a page of this app asks in a browser on the hub computer, and the hub knows a ChurchTools:
 * a device that has joined, or one that has got hold of the computer's cookie, is refused. Pages of other programs on
 * the computer are too, as the cookies of localhost are the same on every port.
 */
export function requireChurchToolsOnHub(requestHeaders: Headers): void {
  if (!hasChurchTools() || !isLoopback(requestHeaders)) throw new HttpError(403, (m) => m.notInHubMode);
  if (!isOwnPage(requestHeaders)) throw new HttpError(403, (m) => m.foreignOrigin);
}

/**
 * Who asks, in hub mode: the hub computer itself or a device that has joined with the pairing code; else null. The
 * others see this name: who has signed in on the computer is not in it.
 */
export async function getHubUser(): Promise<SessionUser | null> {
  if (isLoopback(await headers())) {
    return { id: COMPUTER_ID, firstName: (await getMessages()).server.hubComputer, lastName: '', hub: 'computer' };
  }
  const { hub, user } = await getSession();
  return hub && user ? { ...user, hub: 'device' } : null;
}

/**
 * getHubUser for the pages: on the hub computer also whether Songs Hub runs the hub, and whether somebody has signed in
 * to ChurchTools there, and who.
 */
export async function getHubVisitor(): Promise<SessionUser | null> {
  const user = await getHubUser();
  if (user?.hub !== 'computer') return user;
  const computer: SessionUser = hasLauncher() ? { ...user, songsHub: true } : user;
  if (!hasChurchTools()) return computer;
  const { jar, user: person } = await getSession();
  if (!jar || !person) return { ...computer, churchTools: 'signedOut' };
  return { ...computer, firstName: person.firstName, lastName: person.lastName, churchTools: 'signedIn' };
}

/** Wraps a route handler of the Live section in hub mode; 401 for a device that has not joined. */
export function withHubUser(handler: (user: SessionUser) => Promise<Response>): Promise<Response> {
  return handleRoute(async () => {
    const user = await getHubUser();
    if (!user) throw new HttpError(401, 'unauthenticated');
    return handler(user);
  });
}
