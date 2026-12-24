// Users (password == username) and their sessions.

import { CSRF_TOKEN } from './config.mjs';
import { DAY } from './dates.mjs';

export const COOKIE_NAME = 'ChurchTools_ct_mock';

export const USERS = {
  demo: { password: 'demo', personId: 1, totp: false },
  totp: { password: 'totp', personId: 2, totp: true },
};
export const PERSONS = {
  1: { id: 1, firstName: 'Demo', lastName: 'User', email: 'demo@example.org' },
  2: { id: 2, firstName: 'Totp', lastName: 'User', email: 'totp@example.org' },
};

// a user who may only view songs (no "edit songcategory"): viewer / viewer
USERS.viewer = { password: 'viewer', personId: 3, totp: false };
PERSONS[3] = { id: 3, firstName: 'Viewer', lastName: 'User', email: 'viewer@example.org' };

// a band with the same permissions, to see how requests of several users are shared: band1 / band1 ... band8 / band8
for (let i = 1; i <= 8; i++) {
  USERS[`band${i}`] = { password: `band${i}`, personId: 10 + i, totp: false };
  PERSONS[10 + i] = { id: 10 + i, firstName: `Band ${i}`, lastName: 'User', email: `band${i}@example.org` };
}

export const canEdit = (session) => session.personId !== 3;

/** token -> { personId, authenticated } */
export const sessions = new Map();

export function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}
export function getSession(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  return token ? sessions.get(token) : undefined;
}
export function isAuthed(req) {
  return getSession(req)?.authenticated === true;
}
export function cookieHeader(token, remember = true) {
  const base = `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax`;
  if (!remember) return base; // session cookie
  return `${base}; Expires=${new Date(Date.now() + 30 * DAY).toUTCString()}`;
}

export const csrfOk = (req) => req.headers['csrf-token'] === CSRF_TOKEN;
