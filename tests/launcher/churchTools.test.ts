import assert from 'node:assert/strict';
import http from 'node:http';
import { after, test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { findChurchTools } from '../../hub/launcher/churchTools.mjs';

let answer: { status: number; headers?: Record<string, string>; body?: string };
const asked: string[] = [];
const server = http.createServer((request, response) => {
  asked.push(`${request.method} ${request.url}`);
  response.writeHead(answer.status, answer.headers);
  response.end(answer.body);
}).listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
after(() => server.close());
const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const INFO = JSON.stringify({ build: '1', version: '3.137.0', siteName: 'Church', shortName: 'C' });

test('ChurchTools is known by its public information', async () => {
  answer = { status: 200, body: INFO };
  assert.equal(await findChurchTools(address), 'ok');
  assert.deepEqual(asked, ['GET /api/info']);
});

test('another service is not ChurchTools, and a redirect is not followed', async () => {
  const wrong = [
    { status: 404, body: '{}' },
    { status: 200, body: '<!doctype html>' },
    { status: 200, body: '{"ok":true}' },
    { status: 200, body: 'null' },
    { status: 302, headers: { location: `${address}/other` } },
  ];
  for (const one of wrong) {
    answer = one;
    assert.equal(await findChurchTools(address), 'wrong', JSON.stringify(one));
  }
  assert.ok(!asked.includes('GET /other'));
});

test('without internet, or while ChurchTools is down, nobody can tell', async () => {
  answer = { status: 503 };
  assert.equal(await findChurchTools(address), 'unknown');
  assert.equal(await findChurchTools('http://127.0.0.1:9'), 'unknown');
});
