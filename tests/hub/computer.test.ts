import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, test } from 'node:test';
import { getConfig, hasChurchTools } from '../../src/lib/server/config';
import { HttpError, isOwnPage, requireSameOrigin } from '../../src/lib/server/http';
import { requireChurchToolsOnHub } from '../../src/lib/server/hub/access';

const TOKEN = 'known-only-to-the-server';
(globalThis as { __hubPeerToken?: string }).__hubPeerToken = TOKEN;

beforeEach(() => {
  process.env.HUB_MODE = 'offline';
  process.env.SESSION_SECRET = 's'.repeat(40);
  process.env.CHURCHTOOLS_URL = 'https://a.church.tools';
});

/** As a request from `address` arrives at a route: the server has written the peer header itself. */
const from = (address: string, extra: Record<string, string> = {}) =>
  new Headers({ 'x-hub-peer': `${TOKEN} ${address}`, host: 'localhost:3000', ...extra });
const status = (headers: Headers) => {
  try {
    requireChurchToolsOnHub(headers);
    return 200;
  } catch (err) {
    return (err as HttpError).status;
  }
};

test('ChurchTools is for a browser on the hub computer', () => {
  assert.equal(hasChurchTools(), true);
  assert.equal(getConfig().cookieSecure, false);
  for (const address of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) assert.equal(status(from(address)), 200, address);
  for (const host of ['127.0.0.1:3000', '[::1]:3000', 'localhost']) assert.equal(status(from('::1', { host })), 200, host);
  assert.equal(status(from('::1', { origin: 'http://localhost:3000', 'sec-fetch-site': 'same-origin' })), 200);
});

test('no other device has it, whatever it claims', () => {
  assert.equal(status(from('192.168.1.20')), 403);
  assert.equal(status(from('unknown')), 403);
  assert.equal(status(from('192.168.1.20', { 'x-forwarded-for': '127.0.0.1', 'x-real-ip': '127.0.0.1' })), 403);
  // the header of the server itself, sent by a client
  assert.equal(status(new Headers({ host: 'localhost:3000', 'x-hub-peer': 'guess 127.0.0.1' })), 403);
  assert.equal(status(new Headers({ host: 'localhost:3000' })), 403);
});

test('a website whose name points at the computer is refused', () => {
  for (const host of ['evil.example', 'evil.example:3000', '192.168.1.20:3000', 'localhost.evil.example', ''])
    assert.equal(status(from('127.0.0.1', { host })), 403, host);
});

test('a page of another origin is refused, also one on another port of the computer', () => {
  for (const origin of ['https://evil.example', 'http://localhost:3992', 'http://127.0.0.1:3000', 'null'])
    assert.equal(status(from('::1', { origin })), 403, origin);
  for (const site of ['cross-site', 'same-site']) assert.equal(status(from('::1', { 'sec-fetch-site': site })), 403, site);
  assert.equal(isOwnPage(new Headers({ host: 'localhost:3000', 'sec-fetch-site': 'none' })), true);
});

test('uploads: only from a page of this app, also behind the proxy of the online app', () => {
  const may = (headers: Record<string, string>) => {
    try {
      requireSameOrigin(new Request('http://localhost/', { method: 'POST', headers }));
      return true;
    } catch (err) {
      assert.equal((err as HttpError).status, 403);
      return false;
    }
  };
  const [host, origin, proxied] = ['app:3000', 'https://songs.example', { 'x-forwarded-host': 'songs.example, inner' }];
  assert.equal(may({ host, ...proxied, origin }), true);
  assert.equal(may({ host, ...proxied, origin, 'sec-fetch-site': 'same-origin' }), true);
  assert.equal(may({ host: 'Songs.example', origin }), true);
  assert.equal(may({ host, origin }), false);
  assert.equal(may({ host, ...proxied }), false); // no origin
  assert.equal(may({ host, ...proxied, origin: 'null' }), false);
  assert.equal(may({ host: '', origin: 'file://' }), false);
  for (const site of ['same-site', 'cross-site']) assert.equal(may({ host, ...proxied, origin, 'sec-fetch-site': site }), false);
  // the hub has no proxy: there the host is the one of the request, whatever another header says
  assert.equal(isOwnPage(new Headers({ host, ...proxied, origin })), false);
});

/** Routes that check by themselves who asks, or that have nothing to protect. */
const OTHERS = [
  'api/auth/logout', 'api/auth/me', 'api/branding', 'api/branding/logo', 'api/health', 'api/hub/now-playing',
  'api/hub/freeshow/import', 'api/hub/off', 'api/hub/settings', 'api/hub/settings/autostart',
  'api/hub/settings/restart', 'api/hub/status', 'api/live/cue/[id]', 'hub/join',
];

test('every other route asks for ChurchTools at the one gate', () => {
  const app = path.join(import.meta.dirname, '../../src/app');
  const routes = fs.readdirSync(app, { recursive: true, encoding: 'utf8' }).filter((f) => /[\\/]route\.ts$/.test(f));
  assert.ok(routes.length > 25);
  for (const file of routes) {
    const name = path.dirname(file).replaceAll('\\', '/');
    if (OTHERS.includes(name)) continue;
    const text = fs.readFileSync(path.join(app, file), 'utf8');
    const handlers = text.match(/export async function (GET|POST|PUT|PATCH|DELETE)/g) ?? [];
    assert.ok(handlers.length > 0, name);
    assert.match(text, /withSource\(|withChurchTools\(|await requireChurchToolsAccess\(\)/, name);
  }
});
