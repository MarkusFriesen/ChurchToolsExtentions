// What the launcher asks of the system: the browser, and on macOS a message.
import { spawn } from 'node:child_process';

/** @param {string} command @param {string[]} args */
function run(command, args) {
  const child = spawn(command, args, { stdio: 'ignore', windowsHide: true, detached: true });
  child.on('error', () => undefined);
  child.unref();
}

/** Opens an address in the default browser; SONGS_HUB_NO_BROWSER=1 switches it off for tests. @param {string} url */
export function openBrowser(url) {
  if (process.env.SONGS_HUB_NO_BROWSER === '1') return;
  if (process.platform === 'win32') run('rundll32.exe', ['url.dll,FileProtocolHandler', url]);
  else run(process.platform === 'darwin' ? 'open' : 'xdg-open', [url]);
}

/** Shows an error to the person. On Windows "Songs Hub.exe" shows what is written to stderr. @param {string} text */
export function showError(text) {
  process.stderr.write(`${text}\n`);
  if (process.platform !== 'darwin' || process.env.SONGS_HUB_NO_BROWSER === '1') return;
  run('osascript', ['-e', 'on run argv', '-e', 'display alert "Songs Hub" message (item 1 of argv) as critical',
    '-e', 'end run', text]);
}
