/** Texts of the list of events with its filter, on the download page and in Live. */
export const events = {
  /** date-fns pattern: weekday and time. */
  dateFormat: "EEEE, HH:mm",
  allDays: "All days",
  weeks: (n: number) => `${n} ${n === 1 ? "week" : "weeks"}`,
  filterLabel: (summary: string) => `Filter: ${summary}`,
  changeFilter: "Change filter",
  offline: "Offline: only the events saved on this device.",
  emptyOffline: "No events saved on this device.",
  empty: (weeks: number) => `No events with songs in the next ${weeks} ${weeks === 1 ? "week" : "weeks"}.`,
  listLabel: "Events",
  unnamed: "Untitled event",
  songCount: (n: number) => `${n} ${n === 1 ? "song" : "songs"}`,
  saved: "Available offline",
  filter: {
    title: "Filter events",
    weekdays: "Weekdays",
    allDays: "All days",
    weeksAhead: "Weeks ahead",
    reset: "Default",
    done: "Done",
  },
};
