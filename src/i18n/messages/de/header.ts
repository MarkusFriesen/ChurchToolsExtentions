import { APP_NAME } from "@/lib/appName";
import type { header as en } from "../en/header";

export const header: typeof en = {
  sections: { download: "Download", live: "Live", hub: "Hub" },
  sectionsLabel: "Bereiche",
  home: "Startseite",
  settings: "Einstellungen",
  logout: "Abmelden",
  pageTitles: {
    download: `Download – ${APP_NAME}`,
    login: `Anmelden – ${APP_NAME}`,
    settings: `Liedersynchronisierung – ${APP_NAME}`,
    hubSettings: `Einstellungen – ${APP_NAME}`,
    chordSheets: `Akkordblätter – ${APP_NAME}`,
  },
};
