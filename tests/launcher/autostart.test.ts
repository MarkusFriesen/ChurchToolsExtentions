import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createAutostart } from '../../hub/launcher/autostart.mjs';

const temporary = () => fs.mkdtempSync(path.join(os.tmpdir(), 'songs hub '));

/** Stands for reg.exe: the values of the two keys. */
function registry() {
  const values = new Map<string, string>();
  const calls: string[][] = [];
  const run = async (file: string, args: string[]) => {
    assert.match(file, /System32\\reg\.exe$/);
    calls.push(args);
    const [verb, key] = args;
    const name = key.includes('StartupApproved') ? 'approved' : 'run';
    assert.equal(args[args.indexOf('/v') + 1], 'Songs Hub');
    if (verb === 'add') values.set(name, args[args.indexOf('/d') + 1]);
    if (verb === 'delete') return values.delete(name) ? '' : null;
    const value = values.get(name);
    if (value === undefined) return null;
    return `\r\n${key}\r\n    Songs Hub    ${name === 'run' ? 'REG_SZ' : 'REG_BINARY'}    ${value}\r\n\r\n`;
  };
  return { values, calls, run };
}

/** The launcher's folder of an installation. */
function installed() {
  const app = temporary();
  fs.writeFileSync(path.join(app, 'Songs Hub.exe'), '');
  return { app, folder: path.join(app, 'launcher') };
}

test('Windows: the switch is the value in the registry', async () => {
  const { app, folder } = installed();
  const { values, run } = registry();
  const autostart = createAutostart({ platform: 'win32', folder, run });
  assert.equal(autostart.mustAsk, false); // the installer asks
  assert.equal(await autostart.read(), false);
  await autostart.write(true);
  assert.equal(values.get('run'), `"${path.join(app, 'Songs Hub.exe')}"`);
  assert.equal(await autostart.read(), true);
  await autostart.write(false);
  assert.equal(await autostart.read(), false);
  assert.equal(values.size, 0);
});

test('Windows: what the person does in the Task Manager counts', async () => {
  const { values, run } = registry();
  const autostart = createAutostart({ platform: 'win32', folder: installed().folder, run });
  await autostart.write(true);
  values.set('approved', '0300000012AB34CD56EF0000');
  assert.equal(await autostart.read(), false);
  values.set('approved', '020000000000000000000000');
  assert.equal(await autostart.read(), true);
  values.set('approved', '030000000000000000000000');
  await autostart.write(true);
  assert.equal(await autostart.read(), true);
});

test('Windows: a refused change is an error', async () => {
  const autostart = createAutostart({ platform: 'win32', folder: installed().folder, run: async () => null });
  await assert.rejects(autostart.write(true));
});

test('it cannot be set up from a developer\'s folder, from the disk image, or on another system', async () => {
  const run = async () => assert.fail('nothing may run');
  for (const [platform, folder] of [
    ['win32', path.join(temporary(), 'launcher')],
    ['darwin', '/Volumes/Songs Hub/Songs Hub.app/Contents/Resources/launcher'],
    ['darwin', '/private/var/folders/x/AppTranslocation/1/d/Songs Hub.app/Contents/Resources/launcher'],
    ['darwin', '/Users/x/EventSong/hub/launcher'],
    ['linux', '/opt/launcher'],
  ]) {
    const autostart = createAutostart({ platform, folder, home: temporary(), run });
    assert.equal(await autostart.read(), null, folder);
    assert.equal(autostart.mustAsk, false);
    await autostart.write(true);
  }
});

test('macOS: a file of the person that starts the app of this folder', async () => {
  const home = temporary();
  let disabled = '';
  const options = {
    platform: 'darwin', home,
    run: async (_: string, args: string[]) => (args[0] === 'print-disabled' ? disabled : ''),
  };
  const autostart = createAutostart({ ...options, folder: '/Applications/Songs & Hub.app/Contents/Resources/launcher/' });
  assert.equal(autostart.mustAsk, true);
  assert.equal(await autostart.read(), false);
  await autostart.write(true);
  const file = path.join(home, 'Library/LaunchAgents/io.github.markusfriesen.songs-hub.autostart.plist');
  assert.match(fs.readFileSync(file, 'utf8'), /<string>\/Applications\/Songs &#38; Hub\.app<\/string>/);
  assert.equal(await autostart.read(), true);
  const moved = createAutostart({ ...options, folder: '/Users/x/Songs Hub.app/Contents/Resources/launcher' });
  assert.equal(await moved.read(), false);
  disabled = '"io.github.markusfriesen.songs-hub.autostart" => disabled';
  assert.equal(await autostart.read(), false);
  await autostart.write(false);
  assert.ok(!fs.existsSync(file));
});

test('macOS: the entry of a deleted app removes itself', { skip: spawnSync('sh', ['-c', 'exit 0']).status !== 0 }, async () => {
  const home = temporary();
  const folder = path.posix.join('/nowhere', 'Songs Hub.app/Contents/Resources/launcher');
  await createAutostart({ platform: 'darwin', home, folder, run: async () => '' }).write(true);
  const file = path.join(home, 'Library/LaunchAgents/io.github.markusfriesen.songs-hub.autostart.plist');
  const script = /<string>(if .*?)<\/string>/.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? '';
  const ended = spawnSync('sh', ['-c', script, 'sh', '/nowhere/Songs Hub.app', file.replaceAll('\\', '/')]);
  assert.equal(ended.status, 0);
  assert.ok(!fs.existsSync(file));
});
