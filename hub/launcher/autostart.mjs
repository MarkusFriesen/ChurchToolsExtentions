// Whether Songs Hub starts when the person signs in to the computer, for this person only and without administrator
// rights. Nothing is kept here: it is read from where the system keeps it, as the person can change it there, too.
//
// Windows: a value in the registry, which the installer offers to set and the uninstaller removes. The Task Manager
// switches it off with another value and leaves this one. macOS: a file in ~/Library/LaunchAgents. The person deletes
// an app there by dragging it to the bin, which leaves the file; it removes itself at the next sign-in then.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * `read`: null if it cannot be set up here. `mustAsk`: there is no installer that has asked.
 * @typedef {{ mustAsk: boolean, read: () => Promise<boolean | null>, write: (on: boolean) => Promise<void> }} Autostart
 */
/**
 * Runs a program; what it writes, or null if it fails.
 * @typedef {(file: string, args: string[]) => Promise<string | null>} Run
 */

const NAME = 'Songs Hub';
const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const APPROVED_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run';
const AGENT = 'io.github.markusfriesen.songs-hub.autostart';

/** @type {Run} */
const runProgram = (file, args) => new Promise((resolve) => {
  execFile(file, args, { windowsHide: true, timeout: 5000 }, (err, stdout) => resolve(err ? null : stdout));
});

/** @param {string} program "Songs Hub.exe" @param {Run} run @returns {Autostart} */
function onWindows(program, run) {
  const reg = path.win32.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe');
  return {
    mustAsk: false,
    async read() {
      if (await run(reg, ['query', RUN_KEY, '/v', NAME]) === null) return false;
      // the first byte is odd while it is switched off in the Task Manager
      const approved = await run(reg, ['query', APPROVED_KEY, '/v', NAME]);
      const state = /REG_BINARY\s+([0-9a-f]{2})/i.exec(approved ?? '')?.[1];
      return state === undefined || parseInt(state, 16) % 2 === 0;
    },
    async write(on) {
      if (on && await run(reg, ['add', RUN_KEY, '/v', NAME, '/t', 'REG_SZ', '/d', `"${program}"`, '/f']) === null) {
        throw new Error('the registry refused it');
      }
      await run(reg, ['delete', APPROVED_KEY, '/v', NAME, '/f']);
      if (!on) await run(reg, ['delete', RUN_KEY, '/v', NAME, '/f']);
    },
  };
}

/** @param {string} text */
const escapeXml = (text) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** Opens the app, or removes this file when the app is gone. @param {string} app @param {string} file */
const launchAgent = (app, file) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${AGENT}</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/sh</string><string>-c</string>
    <string>if [ -d "$1" ]; then exec /usr/bin/open "$1"; else rm -f "$2"; fi</string>
    <string>sh</string><string>${escapeXml(app)}</string><string>${escapeXml(file)}</string>
  </array>
  <key>RunAtLoad</key><true/>
</dict>
</plist>
`;

/** @param {string} app "Songs Hub.app" @param {string} home @param {Run} run @returns {Autostart} */
function onMac(app, home, run) {
  const file = path.posix.join(home, 'Library', 'LaunchAgents', `${AGENT}.plist`);
  const domain = `gui/${process.getuid?.() ?? ''}`;
  return {
    mustAsk: true,
    async read() {
      // a file for an app in another folder does not start this one
      if (!fs.existsSync(file) || !fs.readFileSync(file, 'utf8').includes(`<string>${escapeXml(app)}</string>`)) {
        return false;
      }
      const disabled = await run('/bin/launchctl', ['print-disabled', domain]);
      return !new RegExp(`"${AGENT.replaceAll('.', '\\.')}" => (disabled|true)`).test(disabled ?? '');
    },
    async write(on) {
      if (on) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, launchAgent(app, file));
        await run('/bin/launchctl', ['enable', `${domain}/${AGENT}`]);
      } else {
        fs.rmSync(file, { force: true });
        await run('/bin/launchctl', ['bootout', `${domain}/${AGENT}`]);
      }
    },
  };
}

/** @type {Autostart} */
const NOT_HERE = { mustAsk: false, read: async () => null, write: async () => undefined };

/**
 * For the installed program: not for a developer's folder, nor for an app that was opened in its disk image or that
 * macOS runs from a place of its own.
 * @param {{ platform?: string, folder?: string, home?: string, run?: Run }} [options] `folder`: that of the launcher
 */
export function createAutostart({
  platform = process.platform, folder = fileURLToPath(new URL('.', import.meta.url)), home = os.homedir(),
  run = runProgram,
} = {}) {
  if (platform === 'win32') {
    const program = path.join(folder, '..', `${NAME}.exe`);
    return fs.existsSync(program) ? onWindows(program, run) : NOT_HERE;
  }
  if (platform === 'darwin') {
    const app = path.posix.resolve(folder, '../../..');
    const passing = app.startsWith('/Volumes/') || app.includes('/AppTranslocation/');
    return app.endsWith('.app') && !passing ? onMac(app, home, run) : NOT_HERE;
  }
  return NOT_HERE;
}
