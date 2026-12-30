// Tries an installed Songs Hub for real: starts it as its icon does, waits until all servers answer, and quits it.
//   node hub/build/smoke.mjs <with ClickTrack: yes | no> <program> [<argument> ...]
// Uses a data folder and ports of its own; asks neither ChurchTools nor FreeShow and opens no browser.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [clickTrack, program, ...args] = process.argv.slice(2);
if (!program || !['yes', 'no'].includes(clickTrack)) {
  console.error('Usage: node hub/build/smoke.mjs <yes|no> <program> [<argument> ...]');
  process.exit(1);
}
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'songs hub '));
const ports = { hub: 3380, clickTrack: 3381, online: 3382, launcher: 3383 };
const config = { churchTools: 'https://example.church.tools', ports, freeShowPort: null };
fs.writeFileSync(path.join(data, 'config.json'), JSON.stringify(config));

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const answers = (port, page) => fetch(`http://localhost:${port}${page}`, { signal: AbortSignal.timeout(3000) })
  .then((response) => response.ok, () => false);

function fail(message) {
  console.error(message);
  const logs = path.join(data, 'logs');
  for (const name of fs.existsSync(logs) ? fs.readdirSync(logs) : []) {
    console.error(`--- ${name}\n${fs.readFileSync(path.join(logs, name), 'utf8')}`);
  }
  process.exitCode = 1;
}

const env = { ...process.env, SONGS_HUB_DATA_DIR: data, SONGS_HUB_NO_BROWSER: '1' };
const started = spawnSync(program, args, { env, stdio: ['ignore', 'inherit', 'inherit'], timeout: 60_000 });
if (started.status !== 0) fail(`The program ended with ${started.status ?? started.error?.message}`);

const pages = [[ports.hub, '/hub'], [ports.online, '/api/health']];
if (clickTrack === 'yes') pages.push([ports.clickTrack, '/api/health']);
for (const [port, page] of pages) {
  let up = false;
  for (let tries = 0; tries < 120 && !up && !process.exitCode; tries++) {
    up = await answers(port, page);
    if (!up) await wait(500);
  }
  if (up) console.log(`http://localhost:${port}${page} answers`);
  else if (!process.exitCode) fail(`http://localhost:${port}${page} does not answer`);
}
if (clickTrack === 'no' && await answers(ports.clickTrack, '/api/health')) fail('ClickTrack runs, but should not');

const running = path.join(data, 'running.json');
if (fs.existsSync(running)) {
  const { token } = JSON.parse(fs.readFileSync(running, 'utf8'));
  await fetch(`http://127.0.0.1:${ports.launcher}/stop`, { method: 'POST', headers: { 'x-songs-hub-token': token } });
  for (let tries = 0; tries < 50 && fs.existsSync(running); tries++) await wait(200);
  if (fs.existsSync(running) || await answers(ports.hub, '/api/health')) fail('Songs Hub did not quit');
  else console.log('quit');
}
