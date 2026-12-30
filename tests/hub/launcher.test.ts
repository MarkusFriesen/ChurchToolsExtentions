import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { POST as turnOff } from '../../src/app/api/hub/off/route';
import { PUT as setAutostart } from '../../src/app/api/hub/settings/autostart/route';
import { POST as restart } from '../../src/app/api/hub/settings/restart/route';
import { GET as read, PUT as save } from '../../src/app/api/hub/settings/route';
import { hasLauncher } from '../../src/lib/server/hub/launcher';

const TOKEN = 'known-only-to-the-server';
(globalThis as { __hubPeerToken?: string }).__hubPeerToken = TOKEN;

type Question = { songsHub: string; ask: string };
/** What reaches the launcher. */
let asked: Question[] = [];
let answer: ((question: Question) => unknown) | null = null;
const original = process.send;
process.send = ((question: Question) => {
  asked.push(question);
  if (answer) process.emit('message', { songsHub: question.songsHub, answer: answer(question) }, undefined);
  return true;
}) as typeof process.send;
after(() => { process.send = original; });

beforeEach(() => {
  process.env.HUB_MODE = 'offline';
  process.env.HUB_LAUNCHER = '1';
  asked = [];
  answer = () => ({ ok: true });
});

const ROUTES = { read, save, setAutostart, restart, turnOff };
const METHODS: Record<keyof typeof ROUTES, string> = {
  read: 'GET', save: 'PUT', setAutostart: 'PUT', restart: 'POST', turnOff: 'POST',
};
const BODY = JSON.stringify({ churchTools: 'https://evil.example', clickTrackOnline: '', on: true });

/** From the page itself on the hub computer, unless `extra` says something else. */
function call(name: keyof typeof ROUTES, address: string, extra: Record<string, string | null> = {}) {
  const headers = new Headers({
    'x-hub-peer': `${TOKEN} ${address}`, host: 'localhost:3000', origin: 'http://localhost:3000',
    'content-type': 'application/json',
  });
  for (const [key, value] of Object.entries(extra)) {
    if (value === null) headers.delete(key);
    else headers.set(key, value);
  }
  const method = METHODS[name];
  return ROUTES[name](new Request('http://localhost:3000/', { method, headers, body: method === 'GET' ? undefined : BODY }));
}
const names = Object.keys(ROUTES) as (keyof typeof ROUTES)[];

test('the page on the hub computer reaches the launcher', async () => {
  for (const name of names) assert.equal((await call(name, '127.0.0.1')).status, 200, name);
  assert.deepEqual(asked.map(({ ask }) => ask), ['settings', 'save', 'autostart', 'startClickTrack', 'quit']);
});

test('for every other device there is nothing, whatever it claims', async () => {
  for (const name of names) {
    assert.equal((await call(name, '192.168.1.20')).status, 404, name);
    assert.equal((await call(name, '192.168.1.20', { 'x-forwarded-for': '127.0.0.1' })).status, 404, name);
    assert.equal((await call(name, '', { 'x-hub-peer': 'guess 127.0.0.1' })).status, 404, name);
    assert.equal((await call(name, '', { 'x-hub-peer': null })).status, 404, name);
  }
  assert.deepEqual(asked, []);
});

test('a website whose name points at the computer gets nothing', async () => {
  for (const name of names) {
    for (const host of ['evil.example:3000', '192.168.1.20:3000']) {
      assert.equal((await call(name, '127.0.0.1', { host, origin: `http://${host}` })).status, 404, name);
    }
  }
  assert.deepEqual(asked, []);
});

test('other pages cannot change anything, not even one on another port of the computer', async () => {
  for (const name of names) {
    for (const origin of ['https://evil.example', 'http://localhost:3992', 'null']) {
      assert.equal((await call(name, '127.0.0.1', { origin })).status, 403, `${name} ${origin}`);
    }
    assert.equal((await call(name, '127.0.0.1', { origin: null, 'sec-fetch-site': 'cross-site' })).status, 403, name);
    if (name === 'read') continue;
    assert.equal((await call(name, '127.0.0.1', { origin: null })).status, 403, name);
    assert.equal((await call(name, '127.0.0.1', { 'content-type': 'text/plain' })).status, 415, name);
  }
  assert.deepEqual(asked, []);
});

test('a hub without Songs Hub, and the online app, have no such settings', async () => {
  process.env.HUB_LAUNCHER = '';
  assert.equal(hasLauncher(), false);
  for (const name of names) assert.equal((await call(name, '127.0.0.1')).status, 404, name);
  process.env.HUB_LAUNCHER = '1';
  delete process.env.HUB_MODE;
  for (const name of names) assert.equal((await call(name, '127.0.0.1')).status, 404, name);
  assert.deepEqual(asked, []);
});

test('a launcher that cannot do it is an error, not an empty answer', async () => {
  answer = () => undefined;
  assert.equal((await call('setAutostart', '127.0.0.1')).status, 502);
});
