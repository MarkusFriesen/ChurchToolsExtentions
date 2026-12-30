import type { common as en } from "../en/common";

export const common: typeof en = {
  close: "Schließen",
  cancel: "Abbrechen",
  save: "Speichern",
  retry: "Erneut versuchen",
  back: "Zurück",
  loading: "Lädt …",
  language: "Sprache",
  languageAuto: (browserLanguage: string) => `Automatisch (Browser: ${browserLanguage})`,
};
