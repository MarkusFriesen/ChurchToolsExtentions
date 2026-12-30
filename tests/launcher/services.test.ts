import assert from 'node:assert/strict';
import http from 'node:http';
import { after, test } from 'node:test';
import { findChurchTools, findClickTrack } from '../../hub/launcher/services.mjs';
import { listen } from './temporaryHub';

let answer: { status: number; headers?: Record<string, string>; body?: string };
const asked: string[] = [];
const server = http.createServer((request, response) => {
  asked.push(`${request.method} ${request.url}`);
  response.writeHead(answer.status, answer.headers);
  response.end(answer.body);
});
const address = `http://127.0.0.1:${await listen(server)}`;
after(() => server.close());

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

test('the online ClickTrack is known by its health', async () => {
  asked.length = 0;
  answer = { status: 200, body: '{"ok":true}' };
  assert.equal(await findClickTrack(address), 'ok');
  for (const one of [
    { status: 404 }, { status: 200, body: INFO }, { status: 200, body: '{"ok":"yes"}' },
    { status: 307, headers: { location: `${address}/other` } },
  ]) {
    answer = one;
    assert.equal(await findClickTrack(address), 'wrong', JSON.stringify(one));
  }
  assert.deepEqual([...new Set(asked)], ['GET /api/health']);
  answer = { status: 502 };
  assert.equal(await findClickTrack(address), 'unknown');
  assert.equal(await findClickTrack('http://127.0.0.1:9'), 'unknown');
});
