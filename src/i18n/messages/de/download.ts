import type { download as en } from "../en/download";

export const download: typeof en = {
  events: {
    dayFormat: "EEEE, d. MMMM yyyy",
    heading: (day: string) => `Events am ${day}`,
    none: "An diesem Tag gibt es keine Events.",
    nextFormat: "EEEE, d. MMMM",
    next: (day: string) => `Nächstes Event: ${day}`,
    time: (time: string) => `${time} Uhr`,
  },
  songs: {
    noAgenda: "Für dieses Event gibt es keinen Ablaufplan.",
    noSongs: (agenda: string) => `Im Ablaufplan „${agenda}“ sind keine Lieder eingeplant.`,
    songBeamer: "SongBeamer-ZIP",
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
