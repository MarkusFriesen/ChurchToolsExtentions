import assert from 'node:assert/strict';
import http from 'node:http';
import { after, beforeEach, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { CookieJar } from 'tough-cookie';
import { getClickTrackOnlineUrl } from '../../src/lib/server/config';
import { bringClickTracks } from '../../src/lib/server/hub/bringClickTracks';

const SECRET = 'c'.repeat(40);
const EVENT = 7;
const setlist = { event: { id: EVENT, startDate: '2027-01-03T09:00:00Z' }, songs: [{ songId: 1 }], fetchedAt: 'x' };

interface Asked { method?: string; url?: string; headers: http.IncomingHttpHeaders; body: string }
type Answer = (request: Asked, response: http.ServerResponse) => void;

/** A server that keeps what it was asked and answers as the test says. */
async function serve() {
  const it = { url: '', asked: [] as Asked[], answer: ((_, response) => response.end()) as Answer, server: http.createServer() };
  it.server.on('request', async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    const { method, url, headers } = request;
    it.asked.push({ method, url, headers, body });
    it.answer(it.asked.at(-1) as Asked, response);
  });
  await new Promise<void>((resolve) => it.server.listen(0, '127.0.0.1', resolve));
  it.url = `http://127.0.0.1:${(it.server.address() as AddressInfo).port}`;
  after(() => { it.server.closeAllConnections(); it.server.close(); });
  return it;
}
const [online, hub, elsewhere] = [await serve(), await serve(), await serve()];

const status = (code: number, body?: unknown): Answer => (_, response) => {
  response.writeHead(code);
  response.end(body === undefined ? undefined : JSON.stringify(body));
};
/** 404 for the setlist, but the app is there. */
const oldClickTrack: Answer = (request, response) => status(request.url === '/api/health' ? 200 : 404)(request, response);

function signedIn() {
  const jar = new CookieJar();
  jar.setCookieSync('ChurchTools_ct=abc; Path=/; Secure; HttpOnly', 'https://a.church.tools/');
  jar.setCookieSync('login_token=def; Path=/', 'https://a.church.tools/');
  jar.setCookieSync('other=secret; Path=/', 'https://other.example/');
  return jar;
}
const bring = () => bringClickTracks(signedIn(), EVENT);
console.error = () => undefined;

beforeEach(() => {
  Object.assign(process.env, {
    HUB_MODE: 'offline', SESSION_SECRET: 's'.repeat(40), CHURCHTOOLS_URL: 'https://a.church.tools',
    CLICKTRACK_ONLINE_URL: online.url, HUB_CLICKTRACK_URL: hub.url, CLICKTRACK_CUE_SECRET: SECRET,
  });
  for (const server of [online, hub, elsewhere]) server.asked = [];
  online.answer = status(200, setlist);
  hub.answer = status(204);
});

test('the setlist goes from the online ClickTrack to the one on this computer', async () => {
  assert.equal(await bring(), 'saved');
  const [asked] = online.asked;
  assert.deepEqual([online.asked.length, asked.method, asked.url], [1, 'POST', '/api/eventsong/setlist/7']);
  // only the cookies of ChurchTools, and only in the body
  assert.deepEqual(JSON.parse(asked.body), { cookies: 'ChurchTools_ct=abc; login_token=def' });
  assert.equal(asked.headers.cookie, undefined);
  assert.equal(asked.headers.authorization, undefined);
  const [given] = hub.asked;
  assert.deepEqual([given.method, given.url, given.headers.authorization], ['PUT', '/api/hub/setlist/7', `Bearer ${SECRET}`]);
  assert.deepEqual(JSON.parse(given.body), setlist);
  assert.ok(!given.body.includes('abc') && given.headers.cookie === undefined);
  assert.equal(given.headers['content-length'], String(given.body.length));
});

test('a redirect is not followed: neither the session nor the secret goes elsewhere', async () => {
  const away: Answer = (_, response) => { response.writeHead(307, { location: elsewhere.url }); response.end(); };
  online.answer = away;
  assert.equal(await bring(), 'unreachable');
  online.answer = status(200, setlist);
  hub.answer = away;
  assert.equal(await bring(), 'notTaken');
  assert.equal(elsewhere.asked.length, 0);
});

test('whatever goes wrong online has a name, and the ClickTrack here keeps what it has', async () => {
  const cases: [Answer, string][] = [
    [status(401), 'refused'],
    [status(403), 'refused'],
    [status(429), 'refused'],
    [oldClickTrack, 'tooOld'],
    [status(404), 'unreachable'], // the proxy, without the app behind it
    [status(502), 'unreachable'],
    [status(200, { ...setlist, songs: [] }), 'refused'],
    [status(200, { ...setlist, event: { id: 8 } }), 'unreachable'],
    [(_, response) => response.end('<!doctype html>'), 'unreachable'],
    [(_, response) => response.end(`{"event":{"id":7},"songs":["${'x'.repeat(4 * 1024 * 1024)}"]}`), 'unreachable'],
    [(_, response) => response.destroy(), 'unreachable'],
  ];
  for (const [answer, result] of cases) {
    online.answer = answer;
    assert.equal(await bring(), result);
  }
  assert.equal(hub.asked.length, 0);
});

test('a ClickTrack here that does not take them, or is off', async () => {
  hub.answer = status(401);
  assert.equal(await bring(), 'notTaken');
  process.env.HUB_CLICKTRACK_URL = 'http://127.0.0.1:9';
  assert.equal(await bring(), 'notTaken');
});

test('without a session nobody is asked', async () => {
  assert.equal(await bringClickTracks(new CookieJar(), EVENT), 'refused');
  assert.equal(online.asked.length, 0);
});

test('off unless both ClickTracks and the secret are known', async () => {
  for (const name of ['CLICKTRACK_ONLINE_URL', 'HUB_CLICKTRACK_URL', 'CLICKTRACK_CUE_SECRET', 'HUB_MODE']) {
    const before = process.env[name];
    delete process.env[name];
    assert.equal(await bring(), undefined, name);
    process.env[name] = before;
  }
  assert.equal(online.asked.length, 0);
});

test('the session is sent over https only, except to this computer', () => {
  const read = (value: string) => {
    process.env.CLICKTRACK_ONLINE_URL = value;
    return getClickTrackOnlineUrl();
  };
  assert.equal(read(' https://click.example.org/ '), 'https://click.example.org');
  assert.equal(read('http://localhost:3702'), 'http://localhost:3702');
  for (const bad of ['http://click.example.org', 'https://click.example.org/app', 'https://a:b@click.example.org',
    'ftp://click.example.org', 'click.example.org', 'http://localhost.evil.example:80'])
    assert.equal(read(bad), null, bad);
});
