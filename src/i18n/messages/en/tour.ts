import { chordEditor } from "./chordEditor";
import { common } from "./common";
import { download } from "./download";
import { header } from "./header";
import { live } from "./live";
import { settings } from "./settings";

/** Texts of the guided tour. Where a step points at something with a name on screen, its title is that name. */
export const tour = {
  name: "Tour",
  start: "Show the tour again",
  next: "Next",
  done: "Done",
  skip: "Skip tour",
  progress: (current: string, total: string) => `${current}/${total}`,
  /** Per page, in the order of src/lib/client/tourSteps.ts. */
  steps: {
    download: {
      welcome: {
        title: "Welcome to Songs",
        text: "A short tour. Every page shows you around the first time you open it.",
      },
      open: { title: "Choose an event", text: "Its songs open right below it, ready to download." },
      filter: { title: "Days and weeks", text: "Choose which weekdays are listed, and how many weeks ahead." },
      live: { title: header.sections.live, text: "The same songs as chord sheets for the stage, also offline." },
      settings: {
        title: header.settings,
        text: "Language, chord sheets, the song folder for SongBeamer, and this tour again.",
      },
    },
    songs: {
      pdf: { title: "PDF", text: "One PDF with all ticked songs, in the order of the agenda." },
      songbeamer: { title: download.songs.songBeamer, text: "The agenda with all its songs, to open in SongBeamer." },
      select: { title: "Choose songs", text: "Everything is ticked. Untick what you do not need." },
    },
    events: {
      open: { title: "Choose an event", text: "Open it once while online. After that it also opens without a network." },
      filter: { title: "Days and weeks", text: "Choose which weekdays are listed, and how many weeks ahead." },
    },
    setlist: {
      swipe: {
        title: "Swipe to the next song",
        text: "A footswitch works too: it turns one screen at a time, then goes on to the next song.",
      },
      fullScreen: { title: "Tap for full screen", text: "A tap on the chord sheet hides the bars, another one brings them back." },
      songs: { title: "Go to any song", text: "Tap the title to see all songs of the event." },
      key: { title: live.keyPicker.title, text: "Choose another key: chords and capo follow. Only on this device." },
      edit: {
        title: "Wrong chord?",
        text: `Tap here and choose “${live.settings.editChords}” to correct the song on screen.`,
      },
      settings: {
        title: live.setlist.settings,
        text: `With “${live.settings.syncPages}”, one person turns the page for everyone who has it switched on. Also here: text size and the footswitch test.`,
      },
    },
    settings: {
      chords: { title: chordEditor.title, text: "Correct the chords and lyrics that Live shows." },
      sync: {
        title: settings.page.title,
        text: "Shows whether the song files on the server match ChurchTools, and fetches what is new.",
      },
      options: { title: settings.page.options, text: "Which file types are synchronized, and where they are stored." },
      files: { title: "Song files", text: "Files that differ are at the top, each with its next step." },
    },
    chords: {
      open: { title: "Choose a song", text: "Opens its ChordPro file from ChurchTools for editing." },
      reload: { title: chordEditor.reloadList, text: "Shows files that were added in ChurchTools since then." },
    },
    editor: {
      source: {
        title: "Edit the chord sheet",
        text: "A chord stands in square brackets, right before its syllable: A[G]mazing [C]grace.",
      },
      save: { title: common.save, text: "Replaces the file in ChurchTools for everyone. You are asked first." },
    },
  },
};
