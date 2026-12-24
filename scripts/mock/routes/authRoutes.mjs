// Login, second factor and CSRF token.

import crypto from 'node:crypto';
import { CSRF_TOKEN } from '../config.mjs';
import { readJson, sendJson, unauthorized } from '../http.mjs';
import { COOKIE_NAME, USERS, cookieHeader, getSession, parseCookies, sessions } from '../users.mjs';

export async function authRoutes({ req, res, path, method }) {
  if (path === '/api/login' && method === 'POST') {
    const body = await readJson(req);
    const user = body && typeof body.username === 'string' ? USERS[body.username] : undefined;
    if (!user || user.password !== body.password) {
      return sendJson(res, 400, {
        message: 'Benutzername oder Passwort ist falsch.',
        translatedMessage: 'Benutzername oder Passwort ist falsch.',
      });
    }
    const token = crypto.randomBytes(24).toString('hex');
    const remember = body.rememberMe === true;
    sessions.set(token, { personId: user.personId, authenticated: !user.totp, remember });
    const headers = { 'Set-Cookie': cookieHeader(token, remember) };
    if (user.totp) {
      return sendJson(
        res,
        200,
        {
          data: { status: 'totp', personId: user.personId, message: '2-Factor Authentication activated. TOTP needed.' },
        },
        headers,
      );
    }
    return sendJson(res, 200, { data: { status: 'success', personId: user.personId, redirectTo: '' } }, headers);
  }

  if (path === '/api/login/totp' && method === 'POST') {
    const session = getSession(req);
    if (!session) return unauthorized(res);
    const body = await readJson(req);
    if (
      !session.authenticated &&
      body &&
      String(body.code) === '123456' &&
      Number(body.personId) === session.personId
    ) {
      session.authenticated = true;
      const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
      return sendJson(
        res,
        200,
        { data: { status: 'success' } },
        { 'Set-Cookie': cookieHeader(token, session.remember) },
      );
    }
    return sendJson(res, 400, { message: 'Code ungültig' });
  }

  if (path === '/api/csrftoken' && method === 'GET') return sendJson(res, 200, { data: CSRF_TOKEN });
}
