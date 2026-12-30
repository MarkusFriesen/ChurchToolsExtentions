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
/** A ClickTrack that is there, and answers for the setlist as given. */
const clickTrack = (answer: Answer): Answer => (request, response) =>
  (request.url === '/api/health' ? status(200, { ok: true }) : answer)(request, response);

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
  online.answer = clickTrack(status(200, setlist));
  hub.answer = status(204);
});

test('the setlist goes from the online ClickTrack to the one on this computer', async () => {
  assert.equal(await bring(), 'saved');
  assert.deepEqual(online.asked.map(({ method, url }) => `${method} ${url}`),
    ['GET /api/health', 'POST /api/eventsong/setlist/7']);
  const asked = online.asked[1];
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

test('whoever answers at a mistyped address does not get the session', async () => {
  const page: Answer = (_, response) => response.end('<!doctype html>');
  const away: Answer = (_, response) => {
    response.writeHead(302, { location: `${elsewhere.url}/api/health` });
    response.end();
  };
  elsewhere.answer = status(200, { ok: true });
  for (const other of [page, away, status(200, { ok: 'yes' }), status(200), status(404), status(503, { ok: true })]) {
    online.answer = other;
    online.asked = [];
    assert.equal(await bring(), 'unreachable');
    assert.deepEqual(online.asked.map(({ url, body }) => [url, body]), [['/api/health', '']]);
    assert.equal(online.asked[0].headers.cookie, undefined);
  }
  assert.equal(hub.asked.length, 0);
});

test('a slow ChurchTools: the setlist may take as long as on the page of ClickTrack', async (t) => {
  const { timeout } = AbortSignal;
  // 50 times as fast
  t.mock.method(AbortSignal, 'timeout', (ms: number) => timeout.call(AbortSignal, ms / 50));
  online.answer = clickTrack((request, response) => {
    setTimeout(() => status(200, setlist)(request, response), 30_000 / 50);
  });
  assert.equal(await bring(), 'saved');
});

test('a redirect is not followed: neither the session nor the secret goes elsewhere', async () => {
  const away: Answer = (_, response) => { response.writeHead(307, { location: elsewhere.url }); response.end(); };
  online.answer = clickTrack(away);
  assert.equal(await bring(), 'unreachable');
  online.answer = clickTrack(status(200, setlist));
  hub.answer = away;
  assert.equal(await bring(), 'notTaken');
  assert.equal(elsewhere.asked.length, 0);
});

test('whatever goes wrong online has a name, and the ClickTrack here keeps what it has', async () => {
  const cases: [Answer, string][] = [
    [status(401), 'refused'],
    [status(403), 'refused'],
    [status(429), 'refused'],
    [status(404), 'tooOld'],
    [status(502), 'unreachable'],
    [status(200, { ...setlist, songs: [] }), 'refused'],
    [status(200, { ...setlist, event: { id: 8 } }), 'unreachable'],
    [(_, response) => response.end('<!doctype html>'), 'unreachable'],
    [(_, response) => response.end(`{"event":{"id":7},"songs":["${'x'.repeat(4 * 1024 * 1024)}"]}`), 'unreachable'],
    [(_, response) => response.destroy(), 'unreachable'],
  ];
  for (const [answer, result] of cases) {
    online.answer = clickTrack(answer);
    assert.equal(await bring(), result);
  }
  online.answer = status(404); // the proxy, without the app behind it
  assert.equal(await bring(), 'unreachable');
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
