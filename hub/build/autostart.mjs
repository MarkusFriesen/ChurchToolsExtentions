// For the pipeline: whether an installed Songs Hub starts at sign-in, as its settings page sees and changes it.
//   node hub/build/autostart.mjs <launcher folder of the installation> [on | off]
// Prints "on", "off" or "unknown" (it cannot be set up there). Changes the account of the person who runs it.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [folder, wanted] = process.argv.slice(2);
if (!folder || ![undefined, 'on', 'off'].includes(wanted)) {
  console.error('Usage: node hub/build/autostart.mjs <launcher folder> [on|off]');
  process.exit(1);
}
const { createAutostart } = await import(pathToFileURL(path.resolve(folder, 'autostart.mjs')).href);
const autostart = createAutostart();
if (wanted) await autostart.write(wanted === 'on');
const state = await autostart.read();
console.log(state === null ? 'unknown' : state ? 'on' : 'off');
