// Start of Songs Hub, the "computer part": EventSong and ClickTrack for a church without internet.
//   node main.mjs open   what the icon does: starts the hub in the background, or shows the page of the running one
//   node main.mjs run    the hub itself, until it is stopped
//   node main.mjs stop   ends the running hub
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ConfigFileError, isComplete, loadConfig, loadSecrets, writeJson } from './config.mjs';
import { createControl } from './control.mjs';
import { openBrowser, showError } from './desktop.mjs';
import { Hub } from './hub.mjs';
import { findRunning, stopRunning } from './instance.mjs';
import { LogFile } from './logFile.mjs';
import { appFolders, dataFolder, dataPaths } from './paths.mjs';
import { isPortTaken } from './ports.mjs';
import { textsFor } from './texts.mjs';

const START_MS = 20_000;
const UP_MS = 60_000;
const HOST = '127.0.0.1';
const data = dataPaths(dataFolder());
const t = textsFor();
const wait = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** @param {string} message @returns {never} */
function fail(message) {
  showError(message);
  process.exit(1);
}

/** Reads, or creates, the files in the data folder. */
function loadFiles() {
  try {
    return { config: loadConfig(data.config), secrets: loadSecrets(data.secrets) };
  } catch (err) {
    if (err instanceof ConfigFileError) fail(t.errors.file(err.message));
    return fail(t.errors.file(`${data.root}: ${err instanceof Error ? err.message : 'unknown error'}`));
  }
}

async function open() {
  const running = await findRunning(data.running);
  if (running) return openBrowser(`http://${HOST}:${running.port}/`);
  const { config } = loadFiles();
  if (await isPortTaken(HOST, config.ports.launcher)) {
    // or a second click while the first one is starting the hub
    for (let tries = 0; tries < 10; tries++) {
      if (await findRunning(data.running)) return;
      await wait(300);
    }
    fail(t.errors.launcherPort(config.ports.launcher, data.config));
  }
  spawn(process.execPath, [fileURLToPath(import.meta.url), 'run'], {
    detached: true, stdio: 'ignore', windowsHide: true, cwd: data.root,
  }).unref();
  for (const end = Date.now() + START_MS; Date.now() < end; await wait(200)) {
    if (await findRunning(data.running)) return;
  }
  fail(t.errors.notStarted(data.logs));
}

/** Shows the hub page once it is there; the launcher's own page if something has to be done first. */
async function showWhenUp(/** @type {Hub} */ hub) {
  const own = `http://${HOST}:${hub.config.ports.launcher}/`;
  if (!isComplete(hub.config)) return openBrowser(own);
  for (const end = Date.now() + UP_MS; Date.now() < end; await wait(250)) {
    const state = hub.servers.get('hub')?.state;
    if (state === 'running') return openBrowser(hub.url('hub'));
    if (state !== 'starting') break;
  }
  openBrowser(own);
}

async function run() {
  const { config, secrets } = loadFiles();
  const log = new LogFile(data.logs, 'launcher');
  const hub = new Hub({ config, secrets, data, folders: appFolders, log });
  const token = randomBytes(24).toString('base64url');
  let quitting = false;
  const quit = async () => {
    if (quitting) return;
    quitting = true;
    log.line('stopping');
    await hub.stop();
    fs.rmSync(data.running, { force: true });
    log.line('stopped');
    process.exit(0);
  };

  const port = config.ports.launcher;
  const control = createControl({ hub, port, token, quit });
  control.once('error', (err) => {
    log.line(`the launcher's page cannot start: ${err.message}`);
    fail(t.errors.launcherPort(port, data.config));
  });
  // the port is the lock: a second launcher ends here
  control.listen({ host: HOST, port, exclusive: true }, () => {
    writeJson(data.running, { pid: process.pid, port, token });
    log.line(`started, process ${process.pid}, Node.js ${process.version}`);
    for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, quit);
    hub.start();
    void showWhenUp(hub);
  });
}

const command = process.argv[2] ?? 'open';
if (command === 'open') await open();
else if (command === 'run') await run();
else if (command === 'stop') process.exitCode = await stopRunning(data.running) ? 0 : 1;
else fail(`Unknown command: ${command}`);
