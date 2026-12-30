import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { readAddress, readAddresses } from '../../hub/launcher/addresses.mjs';
import {
  ConfigFileError, DEFAULT_PORTS, loadConfig, loadSecrets, parseConfig, writeJson,
} from '../../hub/launcher/config.mjs';
import { LogFile } from '../../hub/launcher/logFile.mjs';
import { dataFolder } from '../../hub/launcher/paths.mjs';

const temporary = () => fs.mkdtempSync(path.join(os.tmpdir(), 'songs hub '));

test('an address is taken as people type it, and only its origin is kept', () => {
  assert.deepEqual(readAddress('https://example.church.tools'), { address: 'https://example.church.tools' });
  assert.deepEqual(readAddress('  example.church.tools/ '), { address: 'https://example.church.tools' });
  assert.deepEqual(readAddress('HTTPS://Example.Church.Tools:8443'), { address: 'https://example.church.tools:8443' });
  assert.deepEqual(readAddress('http://localhost:4000'), { address: 'http://localhost:4000' });
});

test('an address that is not plain https is refused with the reason', () => {
  const problems = {
    '': 'missing',
    'http://example.org': 'notHttps',
    'ftp://example.org': 'notHttps',
    'javascript:alert(1)': 'invalid',
    'https://example.org/api': 'notPlain',
    'https://example.org?x=1': 'notPlain',
    'https://example.org#x': 'notPlain',
    'https://user:pass@example.org': 'notPlain',
    'example': 'invalid',
    'exa mple.org': 'invalid',
    'https://': 'invalid',
  };
  for (const [input, problem] of Object.entries(problems)) assert.deepEqual(readAddress(input), { problem }, input);
  assert.deepEqual(readAddress(undefined), { problem: 'missing' });
});

test('both addresses: ClickTrack may be empty, ChurchTools may not', () => {
  assert.deepEqual(readAddresses({ churchTools: 'a.church.tools', clickTrackOnline: ' ' }),
    { addresses: { churchTools: 'https://a.church.tools', clickTrackOnline: '' } });
  assert.deepEqual(readAddresses({ clickTrackOnline: 'http://click.example.org' }),
    { problems: { churchTools: 'missing', clickTrackOnline: 'notHttps' } });
  for (const nothing of [undefined, null, 'https://a.church.tools', 7, []]) {
    assert.deepEqual(readAddresses(nothing), { problems: { churchTools: 'missing' } });
  }
  assert.deepEqual(readAddresses({ churchTools: ['https://a.church.tools'] }), { problems: { churchTools: 'missing' } });
});

test('the first start writes config.json with the defaults', () => {
  const file = path.join(temporary(), 'new', 'config.json');
  const config = loadConfig(file);
  assert.deepEqual(config, {
    churchTools: '', clickTrackOnline: '', ports: DEFAULT_PORTS, freeShowPort: 5506, autostartAsked: false,
  });
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), config);
});

test('config.json keeps what is set and gets defaults for the rest', () => {
  const file = path.join(temporary(), 'config.json');
  fs.writeFileSync(file, '\uFEFF{"churchTools":"https://a.church.tools/","ports":{"hub":3300},"freeShowPort":null}');
  const config = loadConfig(file);
  assert.equal(config.churchTools, 'https://a.church.tools');
  assert.deepEqual(config.ports, { ...DEFAULT_PORTS, hub: 3300 });
  assert.equal(config.freeShowPort, null);
  assert.equal(config.autostartAsked, false);
});

test('a config.json of version 1.0, with the port of the server that is gone, still works', () => {
  const ports = { hub: 3000, clickTrack: 3992, online: 3100, launcher: 3110 };
  assert.deepEqual(parseConfig({ churchTools: 'https://a.church.tools', ports }).ports, DEFAULT_PORTS);
  assert.equal(parseConfig({ ports: { hub: 3100, online: 3100 } }).ports.hub, 3100);
});

test('a wrong config.json is named and never overwritten', () => {
  const file = path.join(temporary(), 'config.json');
  for (const text of ['{', '[]', '{"ports":{"hub":80}}', '{"ports":{"hub":"3000"}}', '{"freeShowPort":0}']) {
    fs.writeFileSync(file, text);
    assert.throws(() => loadConfig(file), ConfigFileError, text);
    assert.equal(fs.readFileSync(file, 'utf8'), text);
  }
  assert.throws(() => parseConfig({ ports: { hub: 3110 } }), /different/);
  assert.throws(() => parseConfig({ churchTools: 'http://a.church.tools' }), /churchTools/);
});

test('a file that cannot be replaced leaves nothing beside it', () => {
  const folder = temporary();
  const file = path.join(folder, 'config.json');
  fs.mkdirSync(path.join(file, 'x'), { recursive: true }); // no file can take the place of a folder
  assert.throws(() => writeJson(file, {}));
  assert.deepEqual(fs.readdirSync(folder), ['config.json']);
});

test('secrets are made once, long and all different', () => {
  const file = path.join(temporary(), 'secrets.json');
  const secrets = loadSecrets(file);
  assert.equal(new Set(Object.values(secrets)).size, 3);
  for (const secret of Object.values(secrets)) assert.ok(secret.length >= 32);
  assert.deepEqual(loadSecrets(file), secrets);
  fs.writeFileSync(file, '{"cue":"short"}');
  assert.throws(() => loadSecrets(file), ConfigFileError);
});

test('the data folder of each system', () => {
  const posix = (folder: string) => folder.replaceAll('\\', '/');
  assert.equal(posix(dataFolder({ LOCALAPPDATA: 'C:/Users/x/AppData/Local' }, 'win32', 'C:/Users/x')),
    'C:/Users/x/AppData/Local/Songs Hub');
  assert.equal(posix(dataFolder({}, 'darwin', '/Users/x')), '/Users/x/Library/Application Support/Songs Hub');
  const own = temporary();
  assert.equal(dataFolder({ SONGS_HUB_DATA_DIR: own }, 'win32', 'C:/Users/x'), own);
});

test('a log file starts anew when it is full and keeps two older ones', () => {
  const folder = temporary();
  const log = new LogFile(folder, 'hub', 10);
  for (const text of ['11111111', '22222222', '33333333', '44444444']) log.write(text);
  assert.deepEqual(fs.readdirSync(folder).sort(), ['hub.1.log', 'hub.2.log', 'hub.log']);
  assert.equal(fs.readFileSync(path.join(folder, 'hub.log'), 'utf8'), '44444444');
  assert.equal(fs.readFileSync(path.join(folder, 'hub.2.log'), 'utf8'), '22222222');
});
