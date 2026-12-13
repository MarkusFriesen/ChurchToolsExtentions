import type { download as en } from "../en/download";

export const download: typeof en = {
  events: {
    dayFormat: "EEEE, d. MMMM yyyy",
    heading: (day: string) => `Events am ${day}`,
    none: "An diesem Tag gibt es keine Events.",
    time: (time: string) => `${time} Uhr`,
  },
  songs: {
    chooseEvent: "Wähle ein Event aus, um die Lieder des Ablaufplans zu sehen.",
    noAgenda: "Für dieses Event gibt es keinen Ablaufplan.",
    noSongs: (agenda: string) => `Im Ablaufplan „${agenda}“ sind keine Lieder eingeplant.`,
    songBeamer: "SongBeamer-ZIP",
    songBeamerTitle: "Ablaufplan (Schedule.col) mit allen Liedern als .sng-Dateien, direkt in SongBeamer öffnen",
    songBeamerLabel: (agenda: string) => `SongBeamer-ZIP für „${agenda}“ herunterladen`,
    selectAll: "Alle auswählen",
    noPdf: "Kein PDF vorhanden",
    download: (n: number) => `Herunterladen (${n})`,
    merging: "PDFs werden geladen und zusammengeführt …",
  },
  footer: {
    madeWith: "Made with",
    love: "Liebe",
    by: "by Markus",
  },
  errors: {
    serverUnreachable: "Der Server ist nicht erreichbar.",
    requestFailed: (status: number) => `Anfrage fehlgeschlagen (HTTP ${status})`,
    wrongFileType: (typeLabel: string) => `Der Server hat keine ${typeLabel}-Datei zurückgegeben.`,
  },
};
