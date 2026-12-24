"use client";

import { I18nProvider } from "@/i18n/client";
import LiveContent from "./LiveContent";

/**
 * The Live section. A static page (so the installed app opens it without network) that checks the login itself:
 * online, an expired session leads to the login page; offline, the last known user and the saved events are used.
 */
export default function LiveApp() {
  // rendered in the browser only (static page): the language comes from the cookie and the browser
  return (
    <I18nProvider>
      <LiveContent />
    </I18nProvider>
  );
}
