/** A ChurchTools file that maps to a local file name (for the duplicate file name warning). */
export interface DuplicateFile {
  name: string;
  songName: string;
  songId: number;
  arrangementName: string;
}

/** Texts the server sends: error messages of the API and the warnings / errors of the song synchronization. */
export const server = {
  churchToolsBusy: "ChurchTools is receiving too many requests right now. Please try again in a moment.",
  churchToolsUnreachable: "ChurchTools is not answering",

  // --- ChurchTools file downloads ---
  invalidFileUrl: "Invalid file URL",
  fileUrlNotChurchTools: "The file URL must point to the ChurchTools instance",
  fileTooLarge: (name: string, max: string) => `The file "${name}" is too large (max. ${max})`,
  fileLoadTimeout: (name: string) => `Timeout while loading "${name}"`,
  fileLoadFailed: (name: string) => `The file "${name}" could not be loaded`,
  fileLoadFailedStatus: (name: string, status: number) =>
    `The file "${name}" could not be loaded (ChurchTools status ${status})`,
  fileLoadFailedOrSlow: (name: string) => `Loading "${name}" failed or took too long`,
  fileRedirectedUnexpected: (name: string) => `The file "${name}" was redirected to an unexpected location`,
  fileTooManyRedirects: (name: string) => `The file "${name}" was redirected too many times`,

  // --- PDF ---
  fileNotValidPdf: (name: string) => `The file "${name}" is not a valid PDF (session expired?)`,
  pdfUnreadable: (name: string) => `The PDF "${name}" could not be read`,
  mergeFileCount: (max: number) => `Select 1 to ${max} files`,
  invalidFileNames: "Invalid file names",

  // --- SongBeamer export ---
  noAgenda: "This event has no agenda",
  songBeamerNoExport: (agenda: string) => `ChurchTools returned no export for “${agenda}”`,
  songBeamerInvalidZip: (agenda: string) =>
    `The SongBeamer export of “${agenda}” is not a valid ZIP file (session expired?)`,
  songBeamerExportsTooLarge: "The SongBeamer exports are too large",
  songBeamerExportUnreadable: (agenda: string) => `The SongBeamer export of “${agenda}” could not be read`,
  exportEventCount: (max: number) => `Select 1 to ${max} events`,
  eventSelectedTwice: "An event was selected twice",

  // --- live sync between devices ---
  tooManyRooms: "Too many synchronized events",
  tooManyDevices: "Too many devices in this event",
  noEventAccess: "You do not have access to this event in ChurchTools",
  tooManyAttempts: "Too many failed attempts. Please try again in ten minutes.",
  mergeTooLarge: (maxMb: number) => `The files are too large for one PDF (max. ${maxMb} MB)`,
  notConnected: "Not connected to this event",
  invalidDeviceId: "Invalid device ID",
  invalidPosition: "Invalid position",
  invalidSignal: "Invalid connection data",
  tooFast: "Too many page turns at once",
  /** Name shown to the other devices for a user without a first name. */
  someone: "Someone",

  // --- offline hub ---
  hubComputer: "Computer",
  /** Name shown to the others for a device that joined the hub, where nobody logs in with a name. */
  hubDevice: (n: number) => `Device ${n}`,
  notInHubMode: "Not available in the offline hub: this needs ChurchTools.",
  eventNotPrepared: "This event was not downloaded for offline use.",
  hubDirNotWritable: "The folder for offline events (HUB_DATA_DIR) is not writable",

  // --- song store and access ---
  noSongViewPermission: "You don't have permission to view songs in ChurchTools.",
  songsHubFailed: "Songs Hub could not do this",
  freeShowUnreachable: "FreeShow does not answer",
  foreignOrigin: "Request from a foreign origin rejected",
  invalidSong: "ChurchTools returned an invalid song",
  invalidStatusFilter: "Invalid status filter",
  invalidOffset: "Invalid offset",
  invalidLimit: (max: number) => `Limit must be between 1 and ${max}`,
  noCategoryViewRight: "You may not view the songs of this category in ChurchTools.",
  noCategoryEditRight: "You may not edit the songs of this category in ChurchTools.",
  songGone: "This song no longer exists in ChurchTools",
  fileNotInList: (name: string) => `"${name}" is not in the ChurchTools list. Please refresh the list.`,
  fileGoneInChurchTools: (name: string) => `"${name}" no longer exists in ChurchTools`,
  arrangementGone: "This arrangement no longer exists in ChurchTools",
  fileNotInStore: (name: string) => `The file "${name}" is not in the store`,
  noArrangementKnown: (name: string) => `No arrangement in ChurchTools is known for "${name}"`,
  noFileEditPermission: "No permission to change the files of this song in ChurchTools",
  uploadFailed: (detail: string | null) => `Upload to ChurchTools failed${detail ? `: ${detail}` : ""}`,
  oldVersionNotDeleted:
    "The file was uploaded, but the old version could not be deleted in ChurchTools (it now exists twice)",
  uploadedNotFound: "The file was uploaded but cannot be found in ChurchTools",
  uploadRequiresEditRight: "Uploading requires the ChurchTools permission “edit song category”.",
  invalidFileName: "Invalid file name",
  onlyExtensionsAllowed: (extensions: string) => `Only files with the extensions ${extensions} can be uploaded`,
  fileEmpty: "The file is empty",
  fileChangedMeanwhile: (name: string) => `"${name}" was changed in ChurchTools after you opened it`,
  fileAlreadyInStore: (name: string) => `The file "${name}" is already in the store`,
  uploadTooLarge: (maxMb: number) => `The file is too large (max. ${maxMb} MB)`,
  invalidFormData: "Invalid form data",
  noFileSent: "No file was sent",
  storeDirNotCreatable: "The storage location for the songs (SONGS_DIR) cannot be created",
  invalidExtensions: "Invalid file extensions",
  invalidExtension: (ext: string) => `Invalid file extension "${ext}" (allowed: dot + 1–10 letters/digits)`,
  extensionCount: (max: number) => `Enter 1 to ${max} file extensions`,
  extensionsRequireEditRight: "Only users who may edit song categories in ChurchTools can change the file types.",

  // --- song synchronization ---
  invalidSyncKind: "Invalid kind of synchronization",
  syncRunning: "A synchronization is running. Please wait until it has finished.",
  sessionExpired: "Session expired – please sign in again and restart the synchronization.",
  noSongReadPermission: "No permission to read the songs in ChurchTools.",
  syncUnexpectedError: "Unexpected error during the synchronization.",
  warnInvalidFileName: (name: string, songName: string) => `Invalid file name "${name}" (song “${songName}”) – skipped`,
  warnDuplicateFileName: (first: DuplicateFile, second: DuplicateFile) =>
    `Duplicate file name “${second.name}”: “${first.songName}” (song ${first.songId}, ${first.arrangementName}) and ` +
    `“${second.songName}” (song ${second.songId}, ${second.arrangementName}) – only the first file is used`,
  warnChangedBothSides: (name: string) => `"${name}" was changed locally and in ChurchTools – not overwritten`,
  warnLocalDiffers: (name: string) => `"${name}" exists locally with different content – not overwritten`,
  fileNotSaved: (name: string, reason: string) => `"${name}" could not be saved: ${reason}`,
};
