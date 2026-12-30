// The steps of the guided tour: for every page, what they point at. Texts: i18n/messages/<language>/tour.ts.

import type { Messages } from "@/i18n/messages";

type Texts = Messages["tour"]["steps"];
/** The parts of the tour, one per page; the songs of the download page have their own, as they appear later. */
export type TourName = keyof Texts;

/** Something on a page that a step points at. */
export type TourMark =
  | "download" | "live" | "hub" | "settings" | "hub-settings"
  | "songs" | "select" | "pdf" | "songbeamer"
  | "events" | "filter" | "prepare" | "hub-link"
  | "hub-join" | "hub-addresses" | "hub-phone" | "hub-connections" | "hub-freeshow" | "hub-notifications"
  | "hub-events" | "hub-sign-in" | "hub-off"
  | "hub-church-tools" | "hub-click-track" | "hub-servers" | "hub-autostart"
  | "sheet" | "song-title" | "key" | "song-edit" | "song-settings"
  | "chord-sheets" | "sync" | "options" | "files"
  | "chord-files" | "reload-list"
  | "source" | "chord-line" | "save";

/** Marks an element for the tour: `<Paper {...tourMark("events")}>`. */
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
    ready: at("events"),
    steps: [
      { key: "welcome" },
      { key: "open", at: `${at("events")} > *` },
      { key: "filter", at: at("filter") },
      { key: "live", at: at("live") },
      { key: "settings", at: at("settings") },
    ],
  },
  songs: {
    ready: at("songs"),
    steps: [
      { key: "pdf", at: at("pdf") },
      { key: "songbeamer", at: at("songbeamer") },
      { key: "select", at: at("select") },
    ],
  },
  events: {
    ready: `${at("events")} > *`,
    steps: [
      { key: "open", at: `${at("events")} > *` },
      { key: "filter", at: at("filter") },
      { key: "prepare", at: at("prepare") },
      { key: "hubLink", at: at("hub-link") },
    ],
  },
  hubEvents: {
    ready: `${at("events")} > *`,
    steps: [{ key: "open", at: `${at("events")} > *` }],
  },
  hub: {
    ready: at("hub-join"),
    steps: [
      { key: "join", at: at("hub-join") },
      { key: "addresses", at: at("hub-addresses") },
      { key: "phone", at: at("hub-phone") },
      { key: "connections", at: at("hub-connections") },
      { key: "freeShow", at: at("hub-freeshow") },
      { key: "notifications", at: at("hub-notifications") },
      { key: "events", at: at("hub-events") },
      { key: "signIn", at: at("hub-sign-in") },
      { key: "download", at: at("download") },
      { key: "settings", at: at("hub-settings") },
      { key: "off", at: at("hub-off") },
    ],
  },
  hubSettings: {
    ready: at("hub-church-tools"),
    steps: [
      { key: "churchTools", at: at("hub-church-tools") },
      { key: "clickTrack", at: at("hub-click-track") },
      { key: "programs", at: at("hub-servers") },
      { key: "autostart", at: at("hub-autostart") },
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
