import type { chordEditor as en } from "../en/chordEditor";

export const chordEditor: typeof en = {
  title: "Akkordblätter",
  intro: "Akkorde, Texte und Überschriften der ChordPro-Dateien in ChurchTools korrigieren.",
  open: "Akkordblätter bearbeiten",
  noPermission: "Akkordblätter darf nur bearbeiten, wer in ChurchTools Liederkategorien bearbeiten darf.",

  // --- list ---
  listFrom: (when) => `ChurchTools-Liste: Stand ${when}`,
  listNotLoaded: "Die Liederliste wurde noch nicht aus ChurchTools geladen.",
  loadList: "Liste laden",
  reloadList: "Liste neu laden",
  searchPlaceholder: "Lied oder Datei suchen",
  firstOf: (shown, total) => `Die ersten ${shown} von ${total} Dateien. Weitere findest du über die Suche.`,
  noFiles: "In ChurchTools gibt es keine ChordPro-Dateien (.cho oder .chordpro), die du bearbeiten darfst.",

  // --- editor ---
  sourceLabel: (name) => `ChordPro-Text von ${name}`,
  unsaved: "Nicht gespeicherte Änderungen",
  saved: (name) => `„${name}“ in ChurchTools gespeichert.`,
  restored: "Deine nicht gespeicherten Änderungen wurden wiederhergestellt.",
  detailNames: { key: "Tonart", tempo: "Tempo", time: "Taktart" },
  detailsAdded: (details) => `Aus ChurchTools ergänzt, weil es in der Datei fehlte: ${details}. Speichere, um es in die Datei zu übernehmen.`,
  checkKey: (added, other) =>
    `Prüfe die Tonart: Die Akkorde scheinen in ${other} notiert zu sein. Wenn das stimmt, trage ${other} statt ${added} ein, sonst transponiert Live das Lied falsch.`,
  discard: "Verwerfen",
  keepEditing: "Weiter bearbeiten",
  loginExpired: "Deine Anmeldung ist abgelaufen, es wurde nichts gespeichert. Melde dich in einem neuen Tab wieder an und speichere dann hier noch einmal.",
  openLogin: "Anmelden",
  confirmSave: {
    title: "In ChurchTools speichern?",
    text: (name) => `„${name}“ wird in ChurchTools für alle ersetzt. Die bisherige Version wird gelöscht.`,
    confirm: "Speichern",
  },
  confirmOverwrite: {
    title: "Neuere Version überschreiben?",
    text: (name) => `„${name}“ wurde in ChurchTools geändert, nachdem du die Datei geöffnet hast. Wenn du jetzt speicherst, gehen diese Änderungen verloren.`,
    confirm: "Überschreiben",
  },
  confirmLeave: {
    title: "Änderungen verwerfen?",
    text: "Deine Änderungen sind noch nicht in ChurchTools gespeichert.",
    confirm: "Verwerfen",
  },
};
