import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseConfig } from '../../hub/launcher/config.mjs';
import { dataPaths } from '../../hub/launcher/paths.mjs';
import { planServers } from '../../hub/launcher/servers.mjs';
import { retryDelay } from '../../hub/launcher/supervisor.mjs';

const secrets = { eventSongSession: 'e'.repeat(43), clickTrackSession: 't'.repeat(43), cue: 'c'.repeat(43) };
const codes = { hub: 'EVENTS', clickTrack: 'CLICKS' };
const folders = { eventSong: '/app/eventsong', clickTrack: '/app/clicktrack' };

function plan(raw: object, withClickTrack: boolean, env: Record<string, string> = {}) {
  const config = parseConfig({ churchTools: 'https://a.church.tools', ...raw });
  // the types of Next.js want NODE_ENV in every environment
  const own = env as unknown as NodeJS.ProcessEnv;
  const plans = planServers({ config, secrets, codes, data: dataPaths('/data'), folders, withClickTrack, env: own });
  return Object.fromEntries(plans.map((server) => [server.id, server]));
}

test('one EventSong and one ClickTrack, open to the Wi-Fi', () => {
  const plans = plan({}, true);
  assert.deepEqual(Object.keys(plans), ['hub', 'clickTrack']);
  const { hub, clickTrack } = plans;
  assert.deepEqual([hub.host, hub.port, hub.env.HOSTNAME, hub.env.PORT], ['0.0.0.0', 3000, '0.0.0.0', '3000']);
  assert.deepEqual([clickTrack.host, clickTrack.port], ['0.0.0.0', 3992]);
});

test('only the hub may ask the launcher, and each has the pairing code of this run', () => {
  const { hub, clickTrack } = plan({}, true, { HUB_LAUNCHER: '1' });
  assert.equal(hub.env.HUB_LAUNCHER, '1');
  assert.equal(clickTrack.env.HUB_LAUNCHER, undefined);
  assert.deepEqual([hub.env.HUB_PAIRING_CODE, clickTrack.env.HUB_PAIRING_CODE], ['EVENTS', 'CLICKS']);
});

test('both run as hubs, and only EventSong knows ChurchTools, if there is one', () => {
  const { hub, clickTrack } = plan({}, true);
  assert.equal(hub.env.HUB_MODE, 'offline');
  assert.equal(clickTrack.env.HUB_MODE, 'offline');
  assert.equal(hub.env.CHURCHTOOLS_URL, 'https://a.church.tools');
  assert.ok(!('CHURCHTOOLS_URL' in plan({ churchTools: '' }, true).hub.env));
  assert.equal(clickTrack.env.CHURCHTOOLS_URL, undefined);
  assert.notEqual(clickTrack.env.SESSION_SECRET, hub.env.SESSION_SECRET);
  assert.notEqual(clickTrack.env.HUB_DATA_DIR, hub.env.HUB_DATA_DIR);
});

test('ClickTrack and the hub find each other, with one secret and with the ports of config.json', () => {
  const { hub, clickTrack } = plan({ ports: { hub: 3300, clickTrack: 3301 }, freeShowPort: 3399 }, true);
  assert.equal(hub.env.HUB_CLICKTRACK_URL, 'http://localhost:3301');
  assert.equal(clickTrack.env.EVENTSONG_URL, 'http://localhost:3300');
  assert.equal(hub.env.CLICKTRACK_CUE_SECRET, clickTrack.env.EVENTSONG_CUE_SECRET);
  assert.equal(hub.env.HUB_FREESHOW_URL, 'http://localhost:3399');
});

test('the online ClickTrack may send cues, hand services over and is asked for click tracks only when its address is set', () => {
  const without = plan({}, true);
  assert.equal(without.hub.env.HUB_CUE_ORIGINS, undefined);
  assert.equal(without.hub.env.CLICKTRACK_ONLINE_URL, undefined);
  assert.equal(without.clickTrack.env.HUB_HANDOVER_ORIGINS, undefined);
  const set = plan({ clickTrackOnline: 'https://click.example.org' }, true);
  assert.equal(set.hub.env.HUB_CUE_ORIGINS, 'https://click.example.org');
  assert.equal(set.hub.env.CLICKTRACK_ONLINE_URL, 'https://click.example.org');
  assert.equal(set.clickTrack.env.HUB_HANDOVER_ORIGINS, 'https://click.example.org');
  assert.equal(plan({ clickTrackOnline: 'https://click.example.org' }, false).hub.env.CLICKTRACK_ONLINE_URL, undefined);
});

test('without ClickTrack in the installation EventSong runs alone, and FreeShow can be off', () => {
  const { hub, clickTrack } = plan({ freeShowPort: null }, false);
  assert.equal(clickTrack, undefined);
  assert.equal(hub.env.HUB_CLICKTRACK_URL, undefined);
  assert.equal(hub.env.CLICKTRACK_CUE_SECRET, undefined);
  assert.equal(hub.env.HUB_FREESHOW_URL, undefined);
});

test('settings of the computer do not reach the servers, the rest does', () => {
  const { hub } = plan({}, true, {
    Path: '/usr/bin', HUB_PAIRING_CODE: 'ABCDEF', NODE_OPTIONS: '--inspect', COOKIE_SECURE: 'true', hostname: 'pc',
    NODE_ENV: 'development', NEXT_PRIVATE_WORKER: '1', NODE_TLS_REJECT_UNAUTHORIZED: '0',
  });
  assert.equal(hub.env.Path, '/usr/bin');
  assert.equal(hub.env.HUB_PAIRING_CODE, 'EVENTS');
  for (const name of ['NODE_OPTIONS', 'COOKIE_SECURE', 'hostname', 'NEXT_PRIVATE_WORKER', 'NODE_TLS_REJECT_UNAUTHORIZED']) {
    assert.equal(hub.env[name], undefined, name);
  }
  assert.equal(hub.env.NODE_ENV, 'production');
});

test('a proxy of the computer is not used between the servers', () => {
  const lists = (env: Record<string, string>) => {
    const { hub, clickTrack } = plan({}, true, { NODE_USE_ENV_PROXY: '1', HTTP_PROXY: 'http://proxy:8080', ...env });
    assert.equal(hub.env.HTTP_PROXY, 'http://proxy:8080');
    assert.equal(hub.env.NO_PROXY, clickTrack.env.NO_PROXY);
    return Object.entries(hub.env).filter(([name]) => /^no_proxy$/i.test(name));
  };
  assert.deepEqual(lists({}), [['NO_PROXY', 'localhost,127.0.0.1']]);
  assert.deepEqual(lists({ no_proxy: '.example.org' }), [['NO_PROXY', '.example.org,localhost,127.0.0.1']]);
  assert.deepEqual(lists({ NO_PROXY: '*' }), [['NO_PROXY', '*']]);
});

test('a server that keeps ending is started less and less often', () => {
  assert.deepEqual([0, 1, 2, 5, 50].map(retryDelay), [1000, 2000, 4000, 30_000, 30_000]);
});
