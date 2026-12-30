import assert from 'node:assert/strict';
import http from 'node:http';
import { after, beforeEach, test } from 'node:test';
import { createControl } from '../../hub/launcher/control.mjs';
import { freePort, temporaryHub } from './temporaryHub';

const hub = temporaryHub();
let quits = 0;
const token = 'a'.repeat(32);
const port = await freePort(); // must be known before the server is made
const server = createControl({ hub, port, token, quit: () => quits++ }).listen(port, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
after(() => server.close());

beforeEach(() => {
  hub.inTrouble = false;
  quits = 0;
});

function ask(method: string, url: string, headers: Record<string, string> = {}) {
  return new Promise<{ status: number; body: string; location?: string }>((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port, path: url, method, headers }, (response) => {
      let text = '';
      response.on('data', (chunk) => (text += chunk));
      response.on('end', () => resolve({ status: response.statusCode ?? 0, body: text, location: response.headers.location }));
    });
    request.on('error', reject);
    request.end();
  });
}
const own = { origin: `http://127.0.0.1:${port}` };
const settled = () => new Promise((resolve) => setTimeout(resolve, 50));

test('there is no page while the hub can run, and no way to turn it off without the token', async () => {
  for (const url of ['/', '/settings', '/stop']) assert.equal((await ask('GET', url)).status, 404, url);
  for (const url of ['/stop', '/retry', '/settings']) assert.equal((await ask('POST', url, own)).status, 404, url);
  await settled();
  assert.equal(quits, 0);
});

test('a second start learns where to go, and the installer ends the hub, both with the token of running.json', async () => {
  const known = { 'x-songs-hub-token': token };
  assert.equal((await ask('GET', '/ping', { 'x-songs-hub-token': 'b' })).status, 403);
  assert.deepEqual(JSON.parse((await ask('GET', '/ping', known)).body), { url: null }); // still starting
  hub.inTrouble = true;
  assert.deepEqual(JSON.parse((await ask('GET', '/ping', known)).body), { url: `http://127.0.0.1:${port}/` });
  assert.equal((await ask('POST', '/stop', { 'x-songs-hub-token': 'b'.repeat(32) })).status, 403);
  assert.equal((await ask('POST', '/stop', known)).status, 204);
  await settled();
  assert.equal(quits, 1);
});

test('when the hub cannot run there is a page, in the language of the browser', async () => {
  hub.inTrouble = true;
  const german = await ask('GET', '/', { 'accept-language': 'de-DE,de;q=0.9' });
  assert.equal(german.status, 200);
  assert.match(german.body, /Erneut versuchen/);
  assert.match(german.body, /Ausschalten/);
  assert.ok(german.body.includes('data-hub="http://localhost:3000/hub"'));
  assert.match((await ask('GET', '/', { 'accept-language': 'fr,en' })).body, /Try again/);
  assert.equal((await ask('POST', '/retry', own)).location, '/');
  assert.match((await ask('POST', '/stop', own)).body, /Turned off/);
  await settled();
  assert.equal(quits, 1);
});

test('another website can neither read that page nor turn the hub off', async () => {
  hub.inTrouble = true;
  for (const url of ['/', '/state']) {
    assert.equal((await ask('GET', url, { host: `evil.example:${port}` })).status, 403, url);
  }
  for (const headers of [{}, { origin: 'https://evil.example' }, { origin: 'null' }, { origin: 'http://localhost:3000' }]) {
    for (const url of ['/stop', '/retry']) {
      assert.equal((await ask('POST', url, headers as Record<string, string>)).status, 403);
    }
  }
  await settled();
  assert.equal(quits, 0);
});
