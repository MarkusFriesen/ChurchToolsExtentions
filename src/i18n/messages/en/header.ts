import { APP_NAME } from "@/lib/appName";

/** The app header and the browser tab titles. */
export const header = {
  sections: { download: "Download", live: "Live", hub: "Hub" },
  sectionsLabel: "Sections",
  home: "Start page",
  settings: "Settings",
  logout: "Sign out",
  pageTitles: {
    download: `Download – ${APP_NAME}`,
    login: `Sign in – ${APP_NAME}`,
    settings: `Song synchronization – ${APP_NAME}`,
    hubSettings: `Settings – ${APP_NAME}`,
    chordSheets: `Chord sheets – ${APP_NAME}`,
  },
};
