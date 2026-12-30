import type { server as en } from "../en/server";

export const server: typeof en = {
  churchToolsBusy: "ChurchTools bekommt gerade zu viele Anfragen. Bitte versuche es gleich noch einmal.",
  churchToolsUnreachable: "ChurchTools antwortet nicht",

  // --- ChurchTools file downloads ---
  invalidFileUrl: "Ungültige Datei-URL",
  fileUrlNotChurchTools: "Die Datei-URL muss auf die ChurchTools-Instanz zeigen",
  fileTooLarge: (name, max) => `Die Datei "${name}" ist zu groß (max. ${max})`,
  fileLoadTimeout: (name) => `Zeitüberschreitung beim Laden von "${name}"`,
  fileLoadFailed: (name) => `Die Datei "${name}" konnte nicht geladen werden`,
  fileLoadFailedStatus: (name, status) => `Die Datei "${name}" konnte nicht geladen werden (ChurchTools-Status ${status})`,
  fileLoadFailedOrSlow: (name) => `Das Laden von "${name}" ist fehlgeschlagen oder hat zu lange gedauert`,
  fileRedirectedUnexpected: (name) => `Die Datei "${name}" wurde an einen unerwarteten Ort umgeleitet`,
  fileTooManyRedirects: (name) => `Die Datei "${name}" wurde zu oft umgeleitet`,

  // --- PDF ---
  fileNotValidPdf: (name) => `Die Datei "${name}" ist kein gültiges PDF (Sitzung abgelaufen?)`,
  pdfUnreadable: (name) => `Das PDF "${name}" konnte nicht gelesen werden`,
  mergeFileCount: (max) => `Es müssen 1 bis ${max} Dateien ausgewählt sein`,
  invalidFileNames: "Ungültige Dateinamen",

  // --- SongBeamer export ---
  noAgenda: "Für dieses Event gibt es keinen Ablaufplan",
  songBeamerNoExport: (agenda) => `ChurchTools hat für „${agenda}“ keinen Export geliefert`,
  songBeamerInvalidZip: (agenda) => `Der SongBeamer-Export von „${agenda}“ ist keine gültige ZIP-Datei (Sitzung abgelaufen?)`,
  songBeamerExportsTooLarge: "Die SongBeamer-Exporte sind zu groß",
  songBeamerExportUnreadable: (agenda) => `Der SongBeamer-Export von „${agenda}“ konnte nicht gelesen werden`,
  exportEventCount: (max) => `Es müssen 1 bis ${max} Events ausgewählt sein`,
  eventSelectedTwice: "Ein Event wurde doppelt ausgewählt",

  // --- live sync between devices ---
  tooManyRooms: "Zu viele synchronisierte Events",
  tooManyDevices: "Zu viele Geräte in diesem Event",
  noEventAccess: "Du hast in ChurchTools keinen Zugriff auf dieses Event",
  tooManyAttempts: "Zu viele Fehlversuche. Bitte versuche es in zehn Minuten noch einmal.",
  mergeTooLarge: (maxMb) => `Die Dateien sind zu groß für ein PDF (max. ${maxMb} MB)`,
  notConnected: "Nicht mit diesem Event verbunden",
  invalidDeviceId: "Ungültige Geräte-ID",
  invalidPosition: "Ungültige Position",
  invalidSignal: "Ungültige Verbindungsdaten",
  tooFast: "Zu viele Seitenwechsel auf einmal",
  someone: "Jemand",

  // --- offline hub ---
  hubComputer: "Computer",
  hubDevice: (n) => `Gerät ${n}`,
  notInHubMode: "Im Offline-Hub nicht verfügbar: dafür wird ChurchTools gebraucht.",
  eventNotPrepared: "Dieses Event wurde nicht für offline heruntergeladen.",
  hubDirNotWritable: "In den Ordner für Offline-Events (HUB_DATA_DIR) kann nicht geschrieben werden",

  // --- song store and access ---
  noSongViewPermission: "Du hast in ChurchTools keine Berechtigung, Lieder zu sehen.",
  songsHubFailed: "Songs Hub konnte das nicht ausführen",
  freeShowUnreachable: "FreeShow antwortet nicht",
  foreignOrigin: "Anfrage von fremder Herkunft abgelehnt",
  invalidSong: "ChurchTools hat kein gültiges Lied geliefert",
  invalidStatusFilter: "Ungültiger Status-Filter",
  invalidOffset: "Ungültiger Offset",
  invalidLimit: (max) => `Limit muss zwischen 1 und ${max} liegen`,
  noCategoryViewRight: "Du darfst die Lieder dieser Kategorie in ChurchTools nicht sehen.",
  noCategoryEditRight: "Du darfst die Lieder dieser Kategorie in ChurchTools nicht bearbeiten.",
  songGone: "Das Lied gibt es in ChurchTools nicht mehr",
  fileNotInList: (name) => `"${name}" ist in der ChurchTools-Liste nicht vorhanden. Bitte die Liste aktualisieren.`,
  fileGoneInChurchTools: (name) => `"${name}" ist in ChurchTools nicht mehr vorhanden`,
  arrangementGone: "Das Arrangement gibt es in ChurchTools nicht mehr",
  fileNotInStore: (name) => `Die Datei "${name}" ist nicht im Speicher`,
  noArrangementKnown: (name) => `Für "${name}" ist kein Arrangement in ChurchTools bekannt`,
  noFileEditPermission: "Keine Berechtigung, Dateien dieses Lieds in ChurchTools zu ändern",
  uploadFailed: (detail) => `Hochladen nach ChurchTools fehlgeschlagen${detail ? `: ${detail}` : ""}`,
  oldVersionNotDeleted:
    "Die Datei wurde hochgeladen, aber die alte Version konnte in ChurchTools nicht gelöscht werden (jetzt doppelt vorhanden)",
  uploadedNotFound: "Die Datei wurde hochgeladen, ist in ChurchTools aber nicht zu finden",
  uploadRequiresEditRight: "Hochladen ist nur mit dem ChurchTools-Recht „Liederkategorie bearbeiten“ möglich.",
  invalidFileName: "Ungültiger Dateiname",
  onlyExtensionsAllowed: (extensions) => `Nur Dateien mit den Endungen ${extensions} können hochgeladen werden`,
  fileEmpty: "Die Datei ist leer",
  fileChangedMeanwhile: (name) => `"${name}" wurde in ChurchTools geändert, nachdem du die Datei geöffnet hast`,
  fileAlreadyInStore: (name) => `Die Datei "${name}" ist bereits im Speicher`,
  uploadTooLarge: (maxMb) => `Die Datei ist zu groß (max. ${maxMb} MB)`,
  invalidFormData: "Ungültige Formulardaten",
  noFileSent: "Es wurde keine Datei gesendet",
  storeDirNotCreatable: "Der Speicherort für die Lieder (SONGS_DIR) kann nicht angelegt werden",
  invalidExtensions: "Ungültige Dateiendungen",
  invalidExtension: (ext) => `Ungültige Dateiendung "${ext}" (erlaubt: Punkt + 1–10 Buchstaben/Ziffern)`,
  extensionCount: (max) => `Es müssen 1 bis ${max} Dateiendungen angegeben werden`,
  extensionsRequireEditRight: "Die Dateitypen darf nur ändern, wer in ChurchTools Liederkategorien bearbeiten darf.",

  // --- song synchronization ---
  invalidSyncKind: "Ungültige Art der Synchronisierung",
  syncRunning: "Es läuft gerade eine Synchronisierung. Bitte warte, bis sie fertig ist.",
  sessionExpired: "Sitzung abgelaufen – bitte neu anmelden und die Synchronisierung erneut starten.",
  noSongReadPermission: "Keine Berechtigung, die Lieder in ChurchTools zu lesen.",
  syncUnexpectedError: "Unerwarteter Fehler bei der Synchronisierung.",
  warnInvalidFileName: (name, songName) => `Ungültiger Dateiname "${name}" (Lied „${songName}“) – übersprungen`,
  warnDuplicateFileName: (first, second) =>
    `Doppelter Dateiname „${second.name}“: „${first.songName}“ (Lied ${first.songId}, ${first.arrangementName}) und ` +
    `„${second.songName}“ (Lied ${second.songId}, ${second.arrangementName}) – nur die erste Datei wird verwendet`,
  warnChangedBothSides: (name) => `"${name}" wurde lokal und in ChurchTools geändert – nicht überschrieben`,
  warnLocalDiffers: (name) => `"${name}" existiert lokal mit anderem Inhalt – nicht überschrieben`,
  fileNotSaved: (name, reason) => `"${name}" konnte nicht gespeichert werden: ${reason}`,
};
