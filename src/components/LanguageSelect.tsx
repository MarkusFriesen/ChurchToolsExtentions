"use client";

import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import { LOCALE_NAMES, LOCALES, type LocalePreference } from "@/i18n/config";
import { browserLocale, useI18n } from "@/i18n/client";

interface LanguageSelectProps {
  fullWidth?: boolean;
  /** Leaves out the explanation below the field (where it is shown another way). */
  hideHint?: boolean;
}

/** The language switch of the settings: follow the browser, or a fixed language. */
export default function LanguageSelect({ fullWidth = false, hideHint = false }: LanguageSelectProps) {
  const { t, preference, setPreference } = useI18n();
  return (
    <TextField
      select
      size="small"
      label={t.common.language}
      value={preference}
      onChange={(e) => setPreference(e.target.value as LocalePreference)}
      helperText={hideHint ? undefined : t.common.languageHint}
      fullWidth={fullWidth}
      sx={{ minWidth: 220 }}
    >
      <MenuItem value="auto">{t.common.languageAuto(LOCALE_NAMES[browserLocale()])}</MenuItem>
      {LOCALES.map((l) => (
        <MenuItem key={l} value={l} lang={l}>{LOCALE_NAMES[l]}</MenuItem>
      ))}
    </TextField>
  );
}
