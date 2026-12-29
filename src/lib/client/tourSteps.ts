// The steps of the guided tour: for every page, what they point at. Texts: i18n/messages/<language>/tour.ts.

import type { Messages } from "@/i18n/messages";

type Texts = Messages["tour"]["steps"];
/** The parts of the tour, one per page; the songs of the download page have their own, as they appear later. */
export type TourName = keyof Texts;

/** Something on a page that a step points at. */
export type TourMark =
  | "calendar" | "day" | "download" | "live" | "settings"
  | "songs" | "select" | "pdf" | "songbeamer"
  | "events" | "filter"
  | "sheet" | "song-title" | "key" | "song-edit" | "song-settings"
  | "chord-sheets" | "sync" | "options" | "files"
  | "chord-files" | "reload-list"
  | "source" | "chord-line" | "save";

/** Marks an element for the tour: `<Paper {...tourMark("calendar")}>`. */
export const tourMark = (mark: TourMark) => ({ "data-tour": mark });

const at = (mark: TourMark) => `[data-tour="${mark}"]`;

export interface TourStep<Key extends string = string> {
  /** Name of the step in the texts. */
  key: Key;
  /** What the step points at; it is left out while that is not on screen. Without: in the middle of the screen. */
  at?: string;
  /** A picture above the text: a finger sliding sideways. */
  picture?: "swipe";
}

/** `ready`: what has to be on screen before the tour of the page begins. */
export const TOURS: { [N in TourName]: { ready: string; steps: TourStep<keyof Texts[N] & string>[] } } = {
  download: {
    ready: at("day"),
    steps: [
      { key: "welcome" },
      { key: "calendar", at: at("calendar") },
      { key: "day", at: at("day") },
      { key: "live", at: at("live") },
      { key: "settings", at: at("settings") },
    ],
  },
  songs: {
    ready: at("songs"),
    steps: [
      { key: "select", at: at("select") },
      { key: "pdf", at: at("pdf") },
      { key: "songbeamer", at: at("songbeamer") },
    ],
  },
  events: {
    ready: `${at("events")} > *`,
    steps: [
      { key: "open", at: `${at("events")} > *` },
      { key: "filter", at: at("filter") },
    ],
  },
  setlist: {
    ready: `${at("sheet")} > *`,
    steps: [
      { key: "swipe", at: at("sheet"), picture: "swipe" },
      { key: "fullScreen", at: at("sheet") },
      { key: "songs", at: at("song-title") },
      { key: "key", at: at("key") },
      { key: "edit", at: at("song-edit") },
      { key: "settings", at: at("song-settings") },
    ],
  },
  settings: {
    ready: at("sync"),
    steps: [
      { key: "chords", at: at("chord-sheets") },
      { key: "sync", at: at("sync") },
      { key: "options", at: at("options") },
      { key: "files", at: at("files") },
    ],
  },
  chords: {
    ready: at("chord-files"),
    steps: [
      { key: "open", at: `${at("chord-files")} li` },
      { key: "reload", at: at("reload-list") },
    ],
  },
  editor: {
    ready: at("source"),
    steps: [
      { key: "source", at: at("chord-line") },
      { key: "save", at: at("save") },
    ],
  },
};
