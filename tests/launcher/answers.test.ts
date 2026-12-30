import assert from 'node:assert/strict';
import http from 'node:http';
import { after, test } from 'node:test';
import { createAnswers } from '../../hub/launcher/answers.mjs';
import { loadConfig } from '../../hub/launcher/config.mjs';
import { listen, temporaryHub } from './temporaryHub';

// stands for ChurchTools
const churchTools = http.createServer((request, response) => {
  response.writeHead(request.url === '/api/info' ? 200 : 404);
  response.end(JSON.stringify({ version: '3', siteName: 'Church' }));
});
const address = `http://127.0.0.1:${await listen(churchTools)}`;
const other = http.createServer((request, response) => response.end('{}'));
const wrong = `http://127.0.0.1:${await listen(other)}`;
after(() => [churchTools, other].forEach((server) => server.close()));

const hub = temporaryHub();
const autostart = {
  mustAsk: true, on: false, read: async () => autostart.on, write: async (on: boolean) => { autostart.on = on; },
};
let quits = 0;
const onMessage = createAnswers({ hub, autostart, quit: () => quits++ });
const saved = () => loadConfig(hub.data.config);

const ask = (question: object) => new Promise<{ songsHub: string; answer?: Record<string, unknown> }>((resolve) => {
  onMessage({ songsHub: '1', ...question }, (answer, sent) => {
    resolve(answer as { songsHub: string });
    sent();
  });
});

test('the settings: addresses, servers and the autostart as it is', async () => {
  const { answer } = await ask({ ask: 'settings' });
  assert.deepEqual(answer, {
    run: 0,
    addresses: { churchTools: '', clickTrackOnline: '' },
    servers: [{ id: 'hub', port: 3000, state: 'stopped' }, { id: 'clickTrack', port: 3992, state: 'absent' }],
    autostart: false,
  });
  assert.ok(!JSON.stringify(answer).includes(hub.secrets.cue));
});

test('addresses are checked again here, and only a real ChurchTools is saved', async () => {
  const save = async (addresses: unknown) => (await ask({ ask: 'save', addresses })).answer;
  assert.deepEqual(await save({ churchTools: 'http://church.example' }), { problems: { churchTools: 'notHttps' } });
  assert.deepEqual(await save({ churchTools: '' }), { problems: { churchTools: 'missing' } });
  assert.deepEqual(await save(undefined), { problems: { churchTools: 'missing' } });
  assert.deepEqual(await save({ churchTools: address, clickTrackOnline: 'http://click.example' }),
    { problems: { clickTrackOnline: 'notHttps' } });
  assert.deepEqual(await save({ churchTools: wrong }), { problems: { churchTools: 'notChurchTools' } });
  assert.equal(saved().churchTools, '');
  assert.deepEqual(await save({ churchTools: address, clickTrackOnline: '', ports: { hub: 1 } }), { restarts: true });
  assert.equal(saved().churchTools, address);
  assert.equal(saved().ports.hub, 3000);
  await hub.stop(); // the hub restarts after the answer
});

test('the question about the autostart comes once', async () => {
  assert.deepEqual((await ask({ ask: 'start' })).answer, { askAutostart: true });
  assert.deepEqual((await ask({ ask: 'autostart', on: 'yes' })).answer, { autostart: false });
  assert.deepEqual((await ask({ ask: 'start' })).answer, { askAutostart: true });
  assert.deepEqual((await ask({ ask: 'autostart', on: true })).answer, { autostart: true });
  assert.deepEqual((await ask({ ask: 'start' })).answer, { askAutostart: false });
  assert.equal(saved().autostartAsked, true);
});

test('it quits after its answer, and ignores what it does not know', async () => {
  for (const message of [null, 'quit', {}, { ask: 'quit' }, { songsHub: '1', ask: 'constructor' }, { songsHub: 1, ask: 'quit' }]) {
    onMessage(message, () => assert.fail('an answer'));
  }
  assert.equal(quits, 0);
  assert.deepEqual(await ask({ ask: 'quit' }), { songsHub: '1', answer: { ok: true } });
  assert.equal(quits, 1);
});

test('a failure is an answer without content', async () => {
  const failing = createAnswers({
    hub, quit: () => undefined,
    autostart: { ...autostart, write: async () => { throw new Error('refused'); } },
  });
  const answer = await new Promise((resolve) => failing({ songsHub: '2', ask: 'autostart', on: true }, resolve));
  assert.deepEqual(answer, { songsHub: '2' });
});
