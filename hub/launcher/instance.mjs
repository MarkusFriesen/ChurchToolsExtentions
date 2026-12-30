// Only one launcher at a time: the running one has the launcher's port and says in running.json who it is.
import fs from 'node:fs';

/** @typedef {{ pid: number, port: number, token: string }} Running */

/** Where to send the person: the hub's page, or the launcher's if the hub cannot run; null while it starts. */
/** @typedef {Running & { url: string | null }} Found */

/** @param {string} file @returns {Running | null} */
function read(file) {
  try {
    const { pid, port, token } = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Number.isInteger(pid) && Number.isInteger(port) && typeof token === 'string' ? { pid, port, token } : null;
  } catch {
    return null;
  }
}

/** @param {Running} running @param {string} path @param {string} method */
const ask = ({ port, token }, path, method) => fetch(`http://127.0.0.1:${port}${path}`, {
  method, headers: { 'x-songs-hub-token': token }, signal: AbortSignal.timeout(3000),
}).catch(() => null);

/** The pages a launcher sends the person to: nothing else may be opened, as another program can have its port. */
const OWN_PAGE = /^http:\/\/(localhost|127\.0\.0\.1):\d+\/(hub)?$/;

/** @param {number} pid */
function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return /** @type {NodeJS.ErrnoException} */ (err).code === 'EPERM'; // it runs with other rights
  }
}

/**
 * The launcher that runs now, or null. A file left behind by a crash does not count, also when another program has the
 * port by now.
 * @param {string} file @returns {Promise<Found | null>}
 */
export async function findRunning(file) {
  const running = read(file);
  if (!running || !isAlive(running.pid)) return null;
  const response = await ask(running, '/ping', 'GET');
  if (!response?.ok) return null;
  // version 1.0 answers without a body and has a page at any time
  if (response.status === 204) return { ...running, url: `http://127.0.0.1:${running.port}/` };
  try {
    const { url } = await response.json();
    return url === null || (typeof url === 'string' && OWN_PAGE.test(url)) ? { ...running, url } : null;
  } catch {
    return null;
  }
}

/** Ends the running launcher and waits until it is gone; the installer replaces its files next. @param {string} file */
export async function stopRunning(file) {
  const running = await findRunning(file);
  if (!running) return true;
  await ask(running, '/stop', 'POST');
  for (const end = Date.now() + 15_000; Date.now() < end;) {
    if (!isAlive(running.pid)) return true;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return false;
}
