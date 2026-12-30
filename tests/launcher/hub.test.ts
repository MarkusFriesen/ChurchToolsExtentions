import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import { listen, freePort, temporaryHub, until } from './temporaryHub';

/** Stands for the EventSong server: tells its environment. */
const SERVER = `
require('node:http').createServer((request, response) => response.end(JSON.stringify({
  code: process.env.HUB_PAIRING_CODE, churchTools: process.env.CHURCHTOOLS_URL ?? '',
}))).listen(Number(process.env.PORT), process.env.HOSTNAME);`;

const makeHub = async (port: number) => {
  const hub = temporaryHub();
  fs.writeFileSync(path.join(hub.folders.eventSong, 'server.js'), SERVER);
  hub.config.ports = { ...hub.config.ports, hub: port };
  return hub;
};
const environment = async (port: number) => (await fetch(`http://127.0.0.1:${port}/`)).json();

test('the hub starts without an address, and new ones keep the pairing code', async () => {
  const port = await freePort();
  const hub = await makeHub(port);
  hub.start();
  await until(() => hub.isUp);
  const before = await environment(port);
  assert.match(before.code, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(before.churchTools, '');
  const first = hub.servers.get('hub')?.child?.pid;

  assert.equal(hub.change({ churchTools: 'https://a.church.tools', clickTrackOnline: '' }), true);
  await until(() => hub.isUp && hub.servers.get('hub')?.child?.pid !== first);
  assert.deepEqual(await environment(port), { code: before.code, churchTools: 'https://a.church.tools' });
  // the same once more: nothing to restart
  assert.equal(hub.change({ churchTools: 'https://a.church.tools', clickTrackOnline: '' }), false);
  await hub.stop();
  await assert.rejects(environment(port));
});

test('turning off wins over a restart that is under way', async () => {
  const hub = await makeHub(await freePort());
  hub.start();
  await until(() => hub.isUp);
  hub.change({ churchTools: 'https://a.church.tools', clickTrackOnline: '' });
  await hub.stop();
  assert.equal(hub.servers.size, 0);
});

test('a taken port is a trouble until it is free, and trying again does not wait', async () => {
  const other = http.createServer((request, response) => {
    response.writeHead(404);
    response.end();
  });
  const port = await listen(other);
  const hub = await makeHub(port);
  hub.start();
  await until(() => hub.inTrouble);
  assert.equal(hub.states()[0].state, 'portTaken');
  await new Promise((resolve) => other.close(resolve));
  hub.servers.get('hub')?.tryNow();
  hub.servers.get('hub')?.tryNow(); // a second click starts no second server
  await until(() => hub.isUp);
  assert.equal(hub.inTrouble, false);
  await hub.stop();
});

test('a hub that keeps ending is a trouble, too', async () => {
  const hub = await makeHub(await freePort());
  fs.writeFileSync(path.join(hub.folders.eventSong, 'server.js'), 'process.exit(1);');
  hub.start();
  await until(() => hub.inTrouble);
  assert.equal(hub.isUp, false);
  await hub.stop();
});
