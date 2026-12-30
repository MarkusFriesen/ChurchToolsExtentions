// config.json (may be edited by hand while the hub is stopped) and secrets.json in the data folder.
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { readAddress } from './addresses.mjs';

/**
 * @typedef {{ hub: number, clickTrack: number, launcher: number }} Ports
 * @typedef {{ churchTools: string, clickTrackOnline: string, ports: Ports, freeShowPort: number | null,
 *   autostartAsked: boolean }} HubConfig
 * @typedef {{ eventSongSession: string, clickTrackSession: string, cue: string }} HubSecrets
 */

/** `launcher`: how a second start finds the first one, see control.mjs. @type {Ports} */
export const DEFAULT_PORTS = { hub: 3000, clickTrack: 3992, launcher: 3110 };
/** REST port of FreeShow's API */
const DEFAULT_FREESHOW_PORT = 5506;

/** A file in the data folder that cannot be used; `file` is its path. */
export class ConfigFileError extends Error {
  /** @param {string} file @param {string} detail */
  constructor(file, detail) {
    super(`${file}: ${detail}`);
    this.name = 'ConfigFileError';
    this.file = file;
  }
}

/** @param {unknown} value */
const isPort = (value) => Number.isInteger(value) && Number(value) >= 1024 && Number(value) <= 65535;

/**
 * Checks what config.json holds and fills in what is missing. Throws with the name of the wrong entry. Entries it does
 * not know are left out, such as "ports.online" of version 1.0.
 * @param {unknown} raw
 * @returns {HubConfig}
 */
export function parseConfig(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('must be an object');
  const given = /** @type {Record<string, any>} */ (raw);
  /** @param {string} name */
  const address = (name) => {
    if (given[name] === undefined || given[name] === '') return '';
    const result = readAddress(given[name]);
    if ('problem' in result) throw new Error(`"${name}" must be an address like https://example.org`);
    return result.address;
  };
  const ports = { ...DEFAULT_PORTS };
  for (const name of /** @type {(keyof Ports)[]} */ (Object.keys(DEFAULT_PORTS))) {
    const port = given.ports?.[name];
    if (port === undefined) continue;
    if (!isPort(port)) throw new Error(`"ports.${name}" must be a number from 1024 to 65535`);
    ports[name] = port;
  }
  if (new Set(Object.values(ports)).size < Object.keys(ports).length) throw new Error('"ports" must all be different');
  const freeShowPort = given.freeShowPort === undefined ? DEFAULT_FREESHOW_PORT : given.freeShowPort;
  if (freeShowPort !== null && !isPort(freeShowPort)) {
    throw new Error('"freeShowPort" must be a number from 1024 to 65535, or null for off');
  }
  return {
    churchTools: address('churchTools'),
    clickTrackOnline: address('clickTrackOnline'),
    ports,
    freeShowPort,
    autostartAsked: given.autostartAsked === true,
  };
}

/** @param {string} file @returns {unknown} undefined: there is no such file */
function readJson(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (/** @type {NodeJS.ErrnoException} */ (err).code === 'ENOENT') return undefined;
    throw new ConfigFileError(file, 'cannot be read');
  }
  try {
    return JSON.parse(text.replace(/^\uFEFF/, '')); // Windows editors may add a byte order mark
  } catch {
    throw new ConfigFileError(file, 'is not valid JSON');
  }
}

/** Writes the whole file or nothing, readable only for this person. @param {string} file @param {unknown} value */
export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
    fs.renameSync(temporary, file);
  } catch (err) {
    fs.rmSync(temporary, { force: true });
    throw err;
  }
}

/** Reads config.json, or creates it with the defaults. @param {string} file */
export function loadConfig(file) {
  const raw = readJson(file);
  if (raw === undefined) {
    const config = parseConfig({});
    writeJson(file, config);
    return config;
  }
  try {
    return parseConfig(raw);
  } catch (err) {
    throw new ConfigFileError(file, err instanceof Error ? err.message : 'is not valid');
  }
}

/**
 * Reads secrets.json, or creates it with new random secrets. They are never replaced on their own: with a new session
 * secret every device would have to join again.
 * @param {string} file
 * @returns {HubSecrets}
 */
export function loadSecrets(file) {
  const raw = readJson(file);
  if (raw === undefined) {
    const make = () => randomBytes(32).toString('base64url');
    const secrets = { eventSongSession: make(), clickTrackSession: make(), cue: make() };
    writeJson(file, secrets);
    return secrets;
  }
  const { eventSongSession, clickTrackSession, cue } = /** @type {Record<string, unknown>} */ (raw ?? {});
  for (const secret of [eventSongSession, clickTrackSession, cue]) {
    if (typeof secret !== 'string' || secret.length < 32) {
      throw new ConfigFileError(file, 'is damaged; delete it, and all devices join again');
    }
  }
  return /** @type {HubSecrets} */ ({ eventSongSession, clickTrackSession, cue });
}
