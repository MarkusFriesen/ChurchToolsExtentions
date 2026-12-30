// The texts of the launcher: labels and short states only, in German and English.

const en = {
  lang: 'en',
  churchTools: 'ChurchTools address',
  clickTrackOnline: 'ClickTrack address (optional)',
  save: 'Save',
  back: 'Back',
  settings: 'Settings',
  stop: 'Quit',
  open: 'Open',
  stopped: 'Songs Hub has quit',
  servers: { hub: 'Offline hub', clickTrack: 'ClickTrack', handover: 'ClickTrack online' },
  states: { starting: 'Starting', running: 'Running', ended: 'Restarting', stopped: 'Off', absent: 'Not installed' },
  /** @param {number} port */
  portTaken: (port) => `Port ${port} is in use`,
  problems: {
    missing: 'Address missing',
    invalid: 'Not a valid address',
    notHttps: 'The address must start with https://',
    notPlain: 'Only the address, without a path or user name',
    notChurchTools: 'No ChurchTools at this address',
  },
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
  churchTools: 'ChurchTools-Adresse',
  clickTrackOnline: 'ClickTrack-Adresse (optional)',
  save: 'Speichern',
  back: 'Zurück',
  settings: 'Einstellungen',
  stop: 'Beenden',
  open: 'Öffnen',
  stopped: 'Songs Hub ist beendet',
  servers: { hub: 'Offline-Hub', clickTrack: 'ClickTrack', handover: 'ClickTrack online' },
  states: {
    starting: 'Startet', running: 'Läuft', ended: 'Startet neu', stopped: 'Aus', absent: 'Nicht installiert',
  },
  portTaken: (port) => `Port ${port} ist belegt`,
  problems: {
    missing: 'Adresse fehlt',
    invalid: 'Keine gültige Adresse',
    notHttps: 'Die Adresse muss mit https:// beginnen',
    notPlain: 'Nur die Adresse, ohne Pfad und Benutzernamen',
    notChurchTools: 'Kein ChurchTools unter dieser Adresse',
  },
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
