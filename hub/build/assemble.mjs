// Puts together what the installers ship:
//   node hub/build/assemble.mjs <target folder> <EventSong folder> [<ClickTrack folder>]
// Both apps must have been built there (npm run build), on the system and with the Node.js of the installer.
//   <target>/launcher, <target>/eventsong, <target>/clicktrack (if given), <target>/node (this Node.js, its licence)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [target, eventSong, clickTrack] = process.argv.slice(2);
if (!target || !eventSong) {
  console.error('Usage: node hub/build/assemble.mjs <target folder> <EventSong folder> [<ClickTrack folder>]');
  process.exit(1);
}
if (fs.existsSync(target) && fs.readdirSync(target).length) {
  console.error(`${target} is not empty.`);
  process.exit(1);
}

/** Next.js copies .env files into the build, and a developer's data folder may lie next to it: never ship those. */
function isPrivate(root, file) {
  const inside = path.relative(root, file).split(path.sep);
  return /^\.env/.test(inside.at(-1)) || inside[0] === 'data' || /\.sqlite(-\w+)?$/.test(file);
}

/** Copies links as the files behind them: Next.js links packages with absolute paths on Windows. */
function copy(from, to, filter = () => true) {
  fs.cpSync(from, to, { recursive: true, dereference: true, filter });
}

/** The apps must not write into the installation: on macOS that would break the signature of the program. */
function keepReadOnly(app) {
  const file = path.join(app, 'server.js');
  const text = fs.readFileSync(file, 'utf8');
  const changed = text.replace('"isrFlushToDisk":true', '"isrFlushToDisk":false');
  if (changed === text) {
    console.error(`${file}: the setting isrFlushToDisk was not found; has Next.js changed it?`);
    process.exit(1);
  }
  fs.writeFileSync(file, changed);
}

function addApp(source, name) {
  const build = path.join(source, '.next', 'standalone');
  if (!fs.existsSync(path.join(build, 'server.js'))) {
    console.error(`${build} has no server.js: run "npm run build" in ${source} first, outside of any other npm project.`);
    process.exit(1);
  }
  const to = path.join(target, name);
  copy(build, to, (file) => !isPrivate(build, file));
  copy(path.join(source, 'public'), path.join(to, 'public'));
  copy(path.join(source, '.next', 'static'), path.join(to, '.next', 'static'));
  keepReadOnly(to);
  const { version } = JSON.parse(fs.readFileSync(path.join(source, 'package.json'), 'utf8'));
  console.log(`${name} ${version}`);
}

fs.mkdirSync(target, { recursive: true });
copy(fileURLToPath(new URL('../launcher', import.meta.url)), path.join(target, 'launcher'));
addApp(eventSong, 'eventsong');
if (clickTrack) addApp(clickTrack, 'clicktrack');

const links = fs.readdirSync(target, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isSymbolicLink());
if (links.length) {
  console.error(`Links are left, which lead nowhere on another computer: ${links.map((link) => link.name).join(', ')}`);
  process.exit(1);
}

const nodeFolder = path.join(target, 'node');
fs.mkdirSync(nodeFolder);
fs.copyFileSync(process.execPath, path.join(nodeFolder, path.basename(process.execPath)));
const bin = path.dirname(process.execPath);
const licence = [path.join(bin, 'LICENSE'), path.join(bin, '..', 'LICENSE')].find((file) => fs.existsSync(file));
if (licence) fs.copyFileSync(licence, path.join(nodeFolder, 'LICENSE'));
else console.warn('The licence of Node.js was not found next to it.');
console.log(`Node.js ${process.version} ${process.platform} ${process.arch}`);
