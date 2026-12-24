"use client";

// The UI language in the browser: the I18nProvider gives every client component its texts (useT) and the date
// and number formats of the language; getClientMessages() serves code outside of components (API errors).

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Locale as DateFnsLocale } from "date-fns";
import { de as dateFnsDe, enGB as dateFnsEn } from "date-fns/locale";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDateFns } from "@mui/x-date-pickers/AdapterDateFns";
import { deDE, enUS } from "@mui/x-date-pickers/locales";
import {
  DEFAULT_LOCALE,
  INTL_TAGS,
  LOCALE_COOKIE,
  matchLocale,
  preferenceFromCookie,
  type Locale,
  type LocaleInfo,
  type LocalePreference,
} from "./config";
import { messages, type Messages } from "./messages";

const DATE_LOCALES: Record<Locale, DateFnsLocale> = { en: dateFnsEn, de: dateFnsDe };
const PICKER_TEXTS = {
  en: enUS.components.MuiLocalizationProvider.defaultProps.localeText,
  de: deDE.components.MuiLocalizationProvider.defaultProps.localeText,
};

function readCookie(): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

/** The browser's own language (navigator.languages), as far as the app speaks it. */
export function browserLocale(): Locale {
  if (typeof navigator === "undefined") return DEFAULT_LOCALE;
  return matchLocale(navigator.languages?.length ? navigator.languages : [navigator.language]);
}

/** The language in the browser: the one chosen in the settings (cookie), else the browser's. */
export function resolveClientLocale(): LocaleInfo {
  const preference = preferenceFromCookie(readCookie());
  return { locale: preference === "auto" ? browserLocale() : preference, preference };
}

/** Texts for code outside of components (e.g. error messages of API calls). */
export function getClientMessages(): Messages {
  return messages[typeof document === "undefined" ? DEFAULT_LOCALE : resolveClientLocale().locale];
}

export interface I18n {
  locale: Locale;
  /** The choice in the settings ("auto" = follow the browser). */
  preference: LocalePreference;
  setPreference: (preference: LocalePreference) => void;
  t: Messages;
  /** date-fns locale for format(). */
  dateLocale: DateFnsLocale;
  /** Region tag for Intl number and date formats. */
  intlTag: string;
}

const I18nContext = createContext<I18n | null>(null);

/**
 * Provides the UI language. Server-rendered pages pass the language the server chose (`initial`), so both render
 * the same text. The Live section renders in the browser only (static page, also offline) and passes nothing:
 * the language is then read from the cookie and the browser, and the content is rendered in the browser only: the
 * server cannot know the language, and HTML rendered in another language would not match (hydration error).
 */
export function I18nProvider({ initial, children }: { initial?: LocaleInfo; children: ReactNode }) {
  const router = useRouter();
  const [info, setInfo] = useState<LocaleInfo>(
    () => initial ?? (typeof document === "undefined" ? { locale: DEFAULT_LOCALE, preference: "auto" } : resolveClientLocale()),
  );

  // false while rendering on the server and hydrating, true once running in the browser
  const inBrowser = useSyncExternalStore(subscribeNothing, () => true, () => false);

  useEffect(() => {
    document.documentElement.lang = info.locale;
  }, [info.locale]);

  const setPreference = useCallback((preference: LocalePreference) => {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = preference === "auto"
      ? `${LOCALE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`
      : `${LOCALE_COOKIE}=${preference}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
    setInfo(resolveClientLocale());
    // server-rendered parts of the page (headings, metadata) follow
    router.refresh();
  }, [router]);

  const value = useMemo<I18n>(() => ({
    ...info,
    setPreference,
    t: messages[info.locale],
    dateLocale: DATE_LOCALES[info.locale],
    intlTag: INTL_TAGS[info.locale],
  }), [info, setPreference]);

  if (!initial && !inBrowser) return null;

  return (
    <I18nContext.Provider value={value}>
      <LocalizationProvider
        dateAdapter={AdapterDateFns}
        adapterLocale={value.dateLocale}
        localeText={PICKER_TEXTS[info.locale]}
      >
        {children}
      </LocalizationProvider>
    </I18nContext.Provider>
  );
}

const subscribeNothing = () => () => {};

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n needs an I18nProvider above it");
  return value;
}

/** The texts in the current language: `const t = useT(); t.live.songOf(1, 5)`. */
export function useT(): Messages {
  return useI18n().t;
}
