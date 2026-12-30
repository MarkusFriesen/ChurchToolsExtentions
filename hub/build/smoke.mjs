// Tries an installed Songs Hub for real: starts it as its icon does, waits until all servers answer, starts it again,
// hands click tracks over as "Download for offline" does, and turns it off with the button of the hub's page.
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
const ports = { hub: 3380, clickTrack: 3381, launcher: 3383 };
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
const start = () => {
  const { status, error } = spawnSync(program, args, { env, stdio: ['ignore', 'inherit', 'inherit'], timeout: 60_000 });
  if (status !== 0) fail(`The program ended with ${status ?? error?.message}`);
};
start();

const pages = [[ports.hub, '/hub']];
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

const hub = `http://localhost:${ports.hub}`;
const running = path.join(data, 'running.json');
/** @returns {{ pid: number, token: string }} */
const readRunning = () => JSON.parse(fs.readFileSync(running, 'utf8'));
const isAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

if (!process.exitCode) {
  const { pid, token } = readRunning();
  start(); // the icon once more
  if (readRunning().pid !== pid) fail('A second start did not find the first one');
  // the launcher asks the hub itself, and may hear later than this script that it runs
  let url = null;
  for (let tries = 0; tries < 120 && url === null; tries++) {
    if (tries) await wait(500);
    const ping = await fetch(`http://127.0.0.1:${ports.launcher}/ping`, { headers: { 'x-songs-hub-token': token } });
    ({ url } = await ping.json());
  }
  if (url !== `${hub}/hub`) fail(`A second start would open ${url}`);
  if (await answers(ports.launcher, '/')) fail('The launcher shows a page although the hub runs');

  const settings = await fetch(`${hub}/api/hub/settings`).then((response) => response.json());
  if (settings.addresses?.churchTools !== config.churchTools) fail('The hub does not know its settings');
  console.log(`settings: ${settings.servers?.map(({ id, state }) => `${id} ${state}`).join(', ')}`);

  if (clickTrack === 'yes') {
    const { cue } = JSON.parse(fs.readFileSync(path.join(data, 'secrets.json'), 'utf8'));
    const now = new Date().toISOString();
    const { ok, status } = await fetch(`http://localhost:${ports.clickTrack}/api/hub/setlist/1`, {
      method: 'PUT', headers: { authorization: `Bearer ${cue}`, 'content-type': 'application/json' },
      body: JSON.stringify({ event: { id: 1, name: 'Test', startDate: now, endDate: '' }, songs: [], fetchedAt: now }),
    });
    if (ok) console.log('ClickTrack takes click tracks from EventSong');
    else fail(`ClickTrack does not take click tracks from EventSong (${status}): is hub/clicktrack.version too old?`);
  }
}
if (fs.existsSync(running)) {
  const { pid, token } = readRunning();
  const off = await fetch(`${hub}/api/hub/off`, {
    method: 'POST', headers: { origin: hub, 'content-type': 'application/json' }, body: '{}',
  }).then((response) => response.status, (err) => err.message);
  if (off !== 200) {
    fail(`The hub cannot be turned off: ${off}`);
    await fetch(`http://127.0.0.1:${ports.launcher}/stop`, { method: 'POST', headers: { 'x-songs-hub-token': token } });
  }
  for (let tries = 0; tries < 50 && isAlive(pid); tries++) await wait(200);
  const left = [];
  for (const [port, page] of pages) if (await answers(port, page)) left.push(port);
  if (isAlive(pid) || fs.existsSync(running) || left.length) fail(`Songs Hub did not quit ${left}`);
  else console.log('turned off');
}
