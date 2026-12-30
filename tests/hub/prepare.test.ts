import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, beforeEach, mock, test } from 'node:test';
import { CookieJar } from 'tough-cookie';
import type { ChurchToolsContext } from '@/lib/server/auth';
import { handleRoute, json } from '@/lib/server/http';
import { prepareOffline } from '@/lib/server/hub/prepare';
import { readSnapshot, toOfflineCopy, type Snapshot } from '@/lib/server/hub/snapshots';
import { churchToolsSource } from '@/lib/server/source/churchtools/source';

const EVENT = 7;
const START = Date.parse('2026-12-26T10:00:00Z');
const MINUTE = 60_000;

/** The files in ChurchTools by name; one that is not there is answered with 503. */
let files: Record<string, string> = {};
const server = http.createServer((request, response) => {
  const text = files[path.basename(request.url ?? '')];
  response.writeHead(text === undefined ? 503 : 200);
  response.end(text);
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const churchTools = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'songs-prepare-'));
Object.assign(process.env, {
  HUB_MODE: 'offline', SESSION_SECRET: 's'.repeat(40), CHURCHTOOLS_URL: churchTools, HUB_DATA_DIR: dir,
});
mock.timers.enable({ apis: ['Date'], now: START });
after(() => {
  mock.timers.reset();
  server.closeAllConnections();
  server.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
console.error = () => undefined;

/** ChurchTools changes a file: it has another date then, and is loaded again. */
let version = 0;
const arrangement = (id: number, name: string, key: string, isDefault: boolean, withFile = true) => ({
  id, name, keyOfArrangement: key, isDefault,
  files: withFile ? [{
    name: `${name}.chordpro`, fileUrl: `${churchTools}/files/${name}`, meta: { modifiedDate: `v${version}` },
  }] : [],
});
let answers: Record<string, unknown> = {};
const failure = (status?: number) =>
  Object.assign(new Error('failed'), { isAxiosError: true, response: status && { status } });
/** What every request to ChurchTools ends with, if it does. */
let broken: Error | null = null;
const client = {
  get: async (url: string) => {
    if (broken) throw broken;
    if (!(url in answers)) throw failure(404);
    if (answers[url] instanceof Error) throw answers[url];
    return answers[url];
  },
};
/** Every request has its own source, and all the same cache. */
const source = () =>
  churchToolsSource({ client, jar: new CookieJar(), user: { id: 5 } } as unknown as ChurchToolsContext);
const prepare = async () => {
  const response = await handleRoute(async () => json(await prepareOffline(source(), EVENT)));
  return { status: response.status, body: await response.json() as { failed: number; error: string } };
};
const saved = async () => (await readSnapshot(EVENT)) as Snapshot;
const sheets = async () => (await saved()).setlist.songs.map((s) => s.chordPro?.arrangement ?? null);

function plan(withPlannedFile = true) {
  version++;
  const event = { id: EVENT, name: 'Service', startDate: '2026-12-27T09:00:00Z', endDate: '2026-12-27T11:00:00Z' };
  const song = { songId: 1, arrangementId: 11, title: 'Song', arrangement: 'InD' };
  answers = {
    '/permissions/global': { churchservice: { 'view songcategory': [1] } },
    [`/events/${EVENT}`]: { ...event, eventServices: [] },
    [`/events/${EVENT}/agenda`]: { id: 1, name: 'Agenda', items: [{ id: 1, position: 1, type: 'song', title: 'Song', song }] },
    [`/events/${EVENT}/agenda/songs`]: [{
      id: 1, name: 'Song', arrangements: [arrangement(10, 'Standard', 'G', true), arrangement(11, 'InD', 'D', false, withPlannedFile)],
    }],
  };
}

beforeEach(() => {
  Reflect.deleteProperty(globalThis, Symbol.for('event-song-downloader.ctCache'));
  for (const name of fs.readdirSync(dir)) fs.rmSync(path.join(dir, name));
  files = { InD: '[D]Song', Standard: '[G]Song' };
  broken = null;
  mock.timers.setTime(START);
  plan();
});

test('without internet the download says that ChurchTools does not answer, not that the person has no access', async () => {
  for (const error of [failure(), failure(503)]) {
    broken = error;
    const { status, body } = await prepare();
    assert.equal(status, 502);
    assert.doesNotMatch(body.error, /access/);
  }
  broken = failure();
  assert.equal((await prepare()).body.error, 'ChurchTools is not answering');
});

test('an event that ChurchTools does not show the person is still one without access', async () => {
  answers = { ...answers, [`/events/${EVENT}`]: failure(403), [`/events/${EVENT}/agenda`]: failure(403) };
  const { status, body } = await prepare();
  assert.deepEqual([status, body.error], [403, 'You do not have access to this event in ChurchTools']);
});

test('what was known before the internet went away does not count as downloaded now', async () => {
  assert.equal((await prepare()).status, 200);
  const known = await readSnapshot(EVENT);
  broken = failure();
  // just read, for the list of the page for example
  mock.timers.tick(10_000);
  assert.equal((await prepare()).status, 200);
  const again = await readSnapshot(EVENT);
  assert.notEqual(again?.savedAt, known?.savedAt);
  for (const minutes of [1, 40, 70]) {
    mock.timers.setTime(START + minutes * MINUTE);
    const { status, body } = await prepare();
    assert.deepEqual([status, body.error], [502, 'ChurchTools is not answering'], `${minutes} min`);
  }
  assert.deepEqual(await readSnapshot(EVENT), again);
  broken = null;
  assert.equal((await prepare()).status, 200);
});

test('the sheet of the planned arrangement stays when only that of another one can be loaded', async () => {
  assert.equal((await prepare()).body.failed, 0);
  assert.deepEqual(await sheets(), ['InD']);
  delete files.InD;
  plan();
  mock.timers.tick(MINUTE);
  assert.equal((await prepare()).body.failed, 0);
  assert.deepEqual(await sheets(), ['InD']);
});

test('without such a copy the other sheet is there, and the song counts as missing', async () => {
  delete files.InD;
  const counted = async () => {
    const { failed } = (await prepare()).body;
    // the hub's page reads it from the file
    assert.equal(toOfflineCopy(await saved()).failed, failed);
    return failed;
  };
  assert.equal(await counted(), 1);
  assert.deepEqual(await sheets(), ['Standard']);
  // now nothing can be loaded: what is there stays, and is still not the planned one
  files = {};
  plan();
  mock.timers.tick(MINUTE);
  assert.equal(await counted(), 1);
  assert.deepEqual(await sheets(), ['Standard']);
  files = { InD: '[D]Song', Standard: '[G]Song' };
  mock.timers.tick(MINUTE);
  assert.equal(await counted(), 0);
  assert.deepEqual(await sheets(), ['InD']);
});

test('a sheet that was removed in ChurchTools does not come back', async () => {
  await prepare();
  plan(false);
  mock.timers.tick(MINUTE);
  assert.equal((await prepare()).body.failed, 0);
  assert.deepEqual(await sheets(), ['Standard']);
});
