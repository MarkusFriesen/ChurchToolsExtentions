import type { events as en } from "../en/events";

export const events: typeof en = {
  dateFormat: "EEEE, HH:mm 'Uhr'",
  allDays: "Alle Tage",
  weeks: (n: number) => `${n} ${n === 1 ? "Woche" : "Wochen"}`,
  filterLabel: (summary: string) => `Filter: ${summary}`,
  changeFilter: "Filter ändern",
  offline: "Offline: nur die auf diesem Gerät gespeicherten Events.",
  emptyOffline: "Auf diesem Gerät sind keine Events gespeichert.",
  empty: (weeks: number) =>
    weeks === 1 ? "In der nächsten Woche gibt es keine Events mit Liedern." : `In den nächsten ${weeks} Wochen gibt es keine Events mit Liedern.`,
  listLabel: "Events",
  unnamed: "Event ohne Namen",
  songCount: (n: number) => `${n} ${n === 1 ? "Lied" : "Lieder"}`,
  saved: "Offline verfügbar",
  filter: {
    title: "Events filtern",
    weekdays: "Wochentage",
    allDays: "Alle Tage",
    weeksAhead: "Wochen im Voraus",
    reset: "Standard",
    done: "Fertig",
  },
};
