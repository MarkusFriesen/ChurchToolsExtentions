"use client";

import { useSyncExternalStore } from "react";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import { LOCALE_NAMES, LOCALES, type LocalePreference } from "@/i18n/config";
import { browserLocale, useI18n } from "@/i18n/client";

const subscribeNothing = () => () => {};

interface LanguageSelectProps {
  fullWidth?: boolean;
}

/** The language switch: follow the browser, or a fixed language. Its visible name is the heading next to it. */
export default function LanguageSelect({ fullWidth = false }: LanguageSelectProps) {
  const { t, locale, preference, setPreference } = useI18n();
  // the server cannot ask the browser, but without a choice the page is in the browser's language already
  const ofBrowser = useSyncExternalStore(subscribeNothing, browserLocale, () => locale);
  return (
    <TextField
      select
      size="small"
      value={preference}
      onChange={(e) => setPreference(e.target.value as LocalePreference)}
      fullWidth={fullWidth}
      sx={{ minWidth: 220 }}
      slotProps={{ select: { SelectDisplayProps: { "aria-label": t.common.language } } }}
    >
      <MenuItem value="auto">{t.common.languageAuto(LOCALE_NAMES[ofBrowser])}</MenuItem>
      {LOCALES.map((l) => (
        <MenuItem key={l} value={l} lang={l}>{LOCALE_NAMES[l]}</MenuItem>
      ))}
    </TextField>
  );
}
