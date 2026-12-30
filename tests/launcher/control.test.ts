import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { loadConfig, loadSecrets } from '../../hub/launcher/config.mjs';
import { createControl } from '../../hub/launcher/control.mjs';
import { Hub } from '../../hub/launcher/hub.mjs';
import { LogFile } from '../../hub/launcher/logFile.mjs';
import { dataPaths } from '../../hub/launcher/paths.mjs';

const data = dataPaths(fs.mkdtempSync(path.join(os.tmpdir(), 'songs hub ')));
const hub = new Hub({
  config: loadConfig(data.config), secrets: loadSecrets(data.secrets), data,
  folders: { eventSong: data.root, clickTrack: path.join(data.root, 'none') }, log: new LogFile(data.logs, 'launcher'),
});
hub.start = () => undefined; // no servers in this test
let quits = 0;
const token = 'a'.repeat(32);

// the port must be known before the server is made: take a free one
const probe = http.createServer().listen(0, '127.0.0.1');
await new Promise((resolve) => probe.once('listening', resolve));
const { port } = probe.address() as AddressInfo;
await new Promise((resolve) => probe.close(resolve));
const server = createControl({ hub, port, token, quit: () => quits++ }).listen(port, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
after(() => server.close());

function ask(method: string, url: string, headers: Record<string, string> = {}, body = '') {
  return new Promise<{ status: number; body: string; location?: string }>((resolve, reject) => {
    const request = http.request({ host: '127.0.0.1', port, path: url, method, headers }, (response) => {
      let text = '';
      response.on('data', (chunk) => (text += chunk));
      response.on('end', () => resolve({ status: response.statusCode ?? 0, body: text, location: response.headers.location }));
    });
    request.on('error', reject);
    request.end(body);
  });
}
// stands for ChurchTools
const churchTools = http.createServer((request, response) => {
  response.writeHead(request.url === '/api/info' ? 200 : 404);
  response.end(JSON.stringify({ version: '3', siteName: 'Church' }));
}).listen(0, '127.0.0.1');
await new Promise((resolve) => churchTools.once('listening', resolve));
after(() => churchTools.close());
const churchToolsUrl = `http://127.0.0.1:${(churchTools.address() as AddressInfo).port}`;
const own = { origin: `http://127.0.0.1:${port}`, 'content-type': 'application/x-www-form-urlencoded' };

test('without an address the launcher shows the set-up form', async () => {
  assert.equal((await ask('GET', '/')).location, '/settings');
  const form = await ask('GET', '/settings', { 'accept-language': 'de-DE,de;q=0.9' });
  assert.match(form.body, /ChurchTools-Adresse/);
  assert.match((await ask('GET', '/settings', { 'accept-language': 'fr,en' })).body, /ChurchTools address/);
});

test('another website can neither read the page nor stop the hub or change it', async () => {
  assert.equal((await ask('GET', '/settings', { host: `evil.example:${port}` })).status, 403);
  for (const headers of [{}, { origin: 'https://evil.example' }, { origin: 'null' }, { 'x-songs-hub-token': 'b' }]) {
    assert.equal((await ask('POST', '/stop', headers as Record<string, string>)).status, 403);
    assert.equal((await ask('POST', '/settings', headers as Record<string, string>, 'churchTools=x.org')).status, 403);
  }
  assert.equal((await ask('GET', '/ping')).status, 403);
  assert.equal(quits, 0);
});

test('a wrong address comes back with the reason and escaped; a good one is saved', async () => {
  const wrong = await ask('POST', '/settings', own, 'churchTools=%22%3E%3Cscript%3E');
  assert.equal(wrong.status, 400);
  assert.ok(!wrong.body.includes('"><script>'));
  assert.match(wrong.body, /Not a valid address/);
  const other = await ask('POST', '/settings', own, `churchTools=${encodeURIComponent(`http://127.0.0.1:${port}`)}`);
  assert.equal(other.status, 400);
  assert.match(other.body, /No ChurchTools at this address/);
  assert.equal(loadConfig(data.config).churchTools, '');
  assert.equal((await ask('POST', '/settings', own, `churchTools=${encodeURIComponent(churchToolsUrl)}`)).location, '/');
  assert.equal(loadConfig(data.config).churchTools, churchToolsUrl);
  const status = await ask('GET', '/');
  assert.match(status.body, /Not installed/); // ClickTrack
  assert.ok(!status.body.includes(loadSecrets(data.secrets).cue));
});

test('Quit works from the page and with the token of running.json', async () => {
  assert.equal((await ask('GET', '/ping', { 'x-songs-hub-token': token })).status, 204);
  assert.equal((await ask('POST', '/stop', own)).status, 200);
  assert.equal((await ask('POST', '/stop', { 'x-songs-hub-token': token })).status, 200);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(quits, 2);
});
