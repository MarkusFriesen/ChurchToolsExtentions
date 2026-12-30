// The texts of the launcher, for when the hub has no page: short states, in German and English.

const en = {
  lang: 'en',
  retry: 'Try again',
  stop: 'Turn off',
  stopped: 'Turned off',
  starting: 'Starting …',
  /** @param {number} port */
  portTaken: (port) => `Port ${port} is used by another program`,
  /** @param {string} log */
  notRunning: (log) => `The offline hub does not start\n${log}`,
  errors: {
    /** @param {number} port @param {string} file */
    launcherPort: (port, file) => `Port ${port} is used by another program.\n\n${file}`,
    /** @param {string} detail */
    file: (detail) => `A file of Songs Hub cannot be used.\n\n${detail}`,
    /** @param {string} log */
    notStarted: (log) => `Songs Hub did not start.\n\n${log}`,
  },
};

/** @type {typeof en} */
const de = {
  lang: 'de',
  retry: 'Erneut versuchen',
  stop: 'Ausschalten',
  stopped: 'Ausgeschaltet',
  starting: 'Startet …',
  portTaken: (port) => `Port ${port} wird von einem anderen Programm benutzt`,
  notRunning: (log) => `Der Offline-Hub startet nicht\n${log}`,
  errors: {
    launcherPort: (port, file) => `Port ${port} wird von einem anderen Programm benutzt.\n\n${file}`,
    file: (detail) => `Eine Datei von Songs Hub ist nicht lesbar.\n\n${detail}`,
    notStarted: (log) => `Songs Hub ist nicht gestartet.\n\n${log}`,
  },
};

/** @typedef {typeof en} Texts */

/**
 * The first language of an Accept-Language header or a locale that there is; English otherwise.
 * @param {string} [wanted]
 */
export function textsFor(wanted = Intl.DateTimeFormat().resolvedOptions().locale) {
  const first = wanted.split(',').map((part) => part.trim().slice(0, 2).toLowerCase()).find((l) => l === 'de' || l === 'en');
  return first === 'de' ? de : en;
}
