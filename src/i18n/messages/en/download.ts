/** Texts of the download page (calendar, events, song selection) and of the shared API calls. */
export const download = {
  events: {
    /** date-fns pattern of the day in the heading. */
    dayFormat: "EEEE, d MMMM yyyy",
    heading: (day: string) => `Events on ${day}`,
    none: "There are no events on this day.",
    time: (time: string) => time,
  },
  songs: {
    chooseEvent: "Choose an event to see the songs of its agenda.",
    noAgenda: "This event has no agenda.",
    noSongs: (agenda: string) => `No songs are planned in the agenda “${agenda}”.`,
    songBeamer: "SongBeamer ZIP",
    songBeamerTitle: "Agenda (Schedule.col) with all songs as .sng files, to open directly in SongBeamer",
    songBeamerLabel: (agenda: string) => `Download SongBeamer ZIP for “${agenda}”`,
    selectAll: "Select all",
    noPdf: "No PDF available",
    download: (n: number) => `Download (${n})`,
    merging: "Loading and merging PDFs …",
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
