import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { findRunning, stopRunning } from '../../hub/launcher/instance.mjs';
import { listen } from './temporaryHub';

// whatever has the launcher's port
let answer: { status: number; body?: string };
let asked = 0;
const server = http.createServer((request, response) => {
  asked++;
  response.writeHead(answer.status);
  response.end(answer.body);
});
const port = await listen(server);
after(() => server.close());

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'songs hub ')), 'running.json');
/** What a launcher has left in running.json. */
const left = (pid: number) => fs.writeFileSync(file, JSON.stringify({ pid, port, token: 'a' }));
const dead = spawnSync(process.execPath, ['--version']).pid;

test('the running launcher says where to go', async () => {
  left(process.pid);
  for (const url of [null, 'http://localhost:3000/hub', 'http://127.0.0.1:3110/']) {
    answer = { status: 200, body: JSON.stringify({ url }) };
    assert.deepEqual(await findRunning(file), { pid: process.pid, port, token: 'a', url });
  }
  answer = { status: 204 }; // version 1.0
  assert.equal((await findRunning(file))?.url, `http://127.0.0.1:${port}/`);
});

test('another program that has the port by now is no launcher, and what it answers is not opened', async () => {
  left(process.pid);
  const bodies = ['<!doctype html>', 'null', '{}', '[]', '{"url":7}'];
  for (const url of ['C:\\x.exe', 'file:///x', 'https://localhost:1/hub', 'http://localhost:1@evil.example:1/hub',
    'http://localhost:1/hub\nx']) bodies.push(JSON.stringify({ url }));
  for (const body of bodies) {
    answer = { status: 200, body };
    assert.equal(await findRunning(file), null, body);
    assert.equal(await stopRunning(file), true, body);
  }
});

test('a file left by a launcher that has ended does not count', async () => {
  left(dead);
  asked = 0;
  answer = { status: 200, body: '{"url":null}' };
  assert.equal(await findRunning(file), null);
  assert.equal(await stopRunning(file), true);
  assert.equal(asked, 0);
});
