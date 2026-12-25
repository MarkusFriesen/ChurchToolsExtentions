import { cookies } from 'next/headers';
import { getIronSession, type IronSession, type SessionOptions } from 'iron-session';
import type { SessionUser } from '@/lib/types';
import { getConfig } from './config';

export interface SessionData {
  /** Minimal serialized ChurchTools cookie jar (see churchtools.ts). */
  jar?: string;
  user?: SessionUser;
  /** Joined the offline hub with the pairing code. Counts in hub mode only, where a ChurchTools login does not. */
  hub?: true;
  /** Set between password login and the 2FA code. `remember` is the choice made in the password step. */
  pendingTotp?: { personId: number; remember: boolean };
  /** "Eingeloggt bleiben": true = persistent cookie, false = browser-session cookie. Missing (old sessions) = true. */
  remember?: boolean;
  /**
   * Absolute expiry (epoch ms) of a non-remembered session. iron-session cannot combine a
   * browser-session cookie (no max-age) with a seal ttl, so the short lifetime is enforced
   * by getSession() from this (sealed, tamper-proof) value.
   */
  expiresAt?: number;
}

export const SESSION_COOKIE_NAME = 'esd_session';

function sessionOptions(remember: boolean): SessionOptions {
  const config = getConfig();
  return {
    cookieName: SESSION_COOKIE_NAME,
    password: config.sessionSecret,
    ttl: config.sessionTtlSeconds,
    cookieOptions: {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      path: '/',
      // remembered: max-age = ttl (default); otherwise an explicit undefined => browser-session cookie
      ...(remember ? {} : { maxAge: undefined }),
    },
  };
}

/** Switches the session between persistent and browser-session cookie for all following save() calls. */
function applyConfig(session: IronSession<SessionData>): void {
  session.updateConfig(sessionOptions(session.remember !== false));
}

/**
 * Records the "remember me" choice (call on login, before save()) and applies the matching
 * cookie configuration. Non-remembered sessions get an absolute short lifetime.
 */
export function setRemember(session: IronSession<SessionData>, remember: boolean): void {
  session.remember = remember;
  if (remember) delete session.expiresAt;
  else session.expiresAt = Date.now() + getConfig().sessionTtlShortSeconds * 1000;
  applyConfig(session);
}

/** Reads the session and applies the cookie config matching its stored `remember` flag. */
export async function getSession(): Promise<IronSession<SessionData>> {
  const session = await getIronSession<SessionData>(await cookies(), sessionOptions(true));
  if (session.remember === false && (typeof session.expiresAt !== 'number' || session.expiresAt <= Date.now())) {
    // short-lived session expired: behave like an anonymous visitor (the stale cookie is replaced on next save)
    for (const key of Object.keys(session) as (keyof SessionData)[]) delete session[key];
  }
  applyConfig(session);
  return session;
}
