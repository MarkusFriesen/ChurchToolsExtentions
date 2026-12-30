/** Texts of the download page (song selection) and of the shared API calls. */
export const download = {
  songs: {
    noAgenda: "This event has no agenda.",
    noSongs: (agenda: string) => `No songs are planned in the agenda “${agenda}”.`,
    songBeamer: "SongBeamer ZIP",
    selectAll: "Select all",
    noPdf: "No PDF available",
    pdf: (n: number) => `PDF (${n})`,
  },
  footer: {
    madeWith: "Made with",
    love: "love",
    by: "by Markus",
  },
  errors: {
    serverUnreachable: "The server cannot be reached.",
    requestFailed: (status: number) => `Request failed (HTTP ${status})`,
    wrongFileType: (typeLabel: string) => `The server did not return a ${typeLabel} file.`,
  },
};
