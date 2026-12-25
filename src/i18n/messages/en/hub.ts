/** Texts of the offline hub: joining it, its page on the computer, and saving events for it in the event list. */
export const hub = {
  join: {
    title: "Join",
    intro: "Enter the pairing code shown on the computer, or scan the QR code there.",
    code: "Pairing code",
    submit: "Join",
    wrongCode: "This pairing code is wrong. The computer may have a new one since it was restarted.",
    tooManyAttempts: "Too many wrong codes. Please try again in ten minutes.",
  },
  page: {
    title: "Offline hub",
    intro: "Connect the iPads to the same Wi-Fi as this computer, then scan the QR code with the camera.",
    code: "Pairing code",
    qrLabel: (url: string) => `QR code for ${url}`,
    otherAddresses: "If a device cannot open it, try another address of this computer:",
    noAddress: "This computer is not connected to a network. Connect it to the Wi-Fi or router; this page notices by itself.",
    events: "Prepared events",
    noEvents: "No upcoming event is prepared. Start the app without hub mode while online, sign in and choose “Download for offline” next to the event in Live.",
    savedAt: (when: string) => `Saved ${when}`,
    devices: (n: number) => `${n} ${n === 1 ? "device" : "devices"} following`,
    cues: {
      title: "Click cues",
      on: (senders: string) => `ClickTrack may turn the pages: ${senders}`,
      server: "ClickTrack’s server (with the secret)",
      off: "Off. To let ClickTrack on this computer turn the pages, set HUB_CUE_ORIGINS to its address.",
      last: (time: string) => `Last cue at ${time}`,
      none: "No cue has arrived since the start.",
    },
  },
  prepare: {
    download: "Download for offline",
    working: "Downloading …",
    ready: (when: string) => `Ready offline since ${when}`,
    refresh: "Download again",
    failed: (n: number) => `${n} ${n === 1 ? "chord sheet is" : "chord sheets are"} missing. Please download again.`,
  },
};
