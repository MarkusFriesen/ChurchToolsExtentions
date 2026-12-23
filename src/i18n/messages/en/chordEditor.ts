/** Texts of the chord sheet editor (settings) and its list of files. */
export const chordEditor = {
  title: "Chord sheets",
  /** On the settings page, above the button that opens the list. */
  intro: "Correct chords, lyrics and headings of the ChordPro files in ChurchTools.",
  open: "Edit chord sheets",
  noPermission: "Only people who may edit song categories in ChurchTools can edit chord sheets.",

  // --- list ---
  listFrom: (when: string) => `ChurchTools list from ${when}`,
  listNotLoaded: "The song list has not been loaded from ChurchTools yet.",
  loadList: "Load list",
  reloadList: "Reload list",
  searchPlaceholder: "Search song or file",
  firstOf: (shown: string, total: string) => `The first ${shown} of ${total} files. Search to find others.`,
  noFiles: "There are no ChordPro files (.cho or .chordpro) in ChurchTools that you may edit.",

  // --- editor ---
  sourceLabel: (name: string) => `ChordPro text of ${name}`,
  unsaved: "Unsaved changes",
  saved: (name: string) => `“${name}” saved to ChurchTools.`,
  restored: "Your unsaved changes were restored.",
  detailNames: { key: "Key", tempo: "Tempo", time: "Time" },
  detailsAdded: (details: string) => `Added from ChurchTools because the file did not state it: ${details}. Save to keep it in the file.`,
  checkKey: (added: string, other: string) =>
    `Check the key: the chords seem to be written in ${other}. If they are, enter ${other} instead of ${added}, otherwise Live transposes the song wrongly.`,
  discard: "Discard",
  keepEditing: "Keep editing",
  loginExpired: "Your login has expired, nothing was saved. Sign in again in a new tab, then save here once more.",
  openLogin: "Sign in",
  confirmSave: {
    title: "Save to ChurchTools?",
    text: (name: string) => `“${name}” will be replaced in ChurchTools for everyone. The previous version is deleted.`,
    confirm: "Save",
  },
  confirmOverwrite: {
    title: "Overwrite the newer version?",
    text: (name: string) => `“${name}” was changed in ChurchTools after you opened it. If you save now, those changes will be lost.`,
    confirm: "Overwrite",
  },
  confirmLeave: {
    title: "Discard changes?",
    text: "Your changes are not saved to ChurchTools yet.",
    confirm: "Discard",
  },
};
