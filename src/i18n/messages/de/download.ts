import type { download as en } from "../en/download";

export const download: typeof en = {
  songs: {
    noAgenda: "Für dieses Event gibt es keinen Ablaufplan.",
    noSongs: (agenda: string) => `Im Ablaufplan „${agenda}“ sind keine Lieder eingeplant.`,
    songBeamer: "SongBeamer-ZIP",
    selectAll: "Alle auswählen",
    noPdf: "Kein PDF vorhanden",
    pdf: (n: number) => `PDF (${n})`,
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
