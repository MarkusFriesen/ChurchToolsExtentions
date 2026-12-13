// Languages of the UI. The language is chosen in the settings (kept in the LOCALE_COOKIE, readable by the server and
// the browser); without a choice the app follows the browser: Accept-Language on the server, navigator.languages
// in the browser. English is the fallback for any other language.

export const LOCALES = ["en", "de"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** The choice in the settings: a language, or "auto" (follow the browser; no cookie). */
export type LocalePreference = Locale | "auto";

/** The language in use and the choice it came from. */
export interface LocaleInfo {
  locale: Locale;
  preference: LocalePreference;
}

/** Cookie with the chosen language. Missing = follow the browser. */
export const LOCALE_COOKIE = "esd_lang";

/** Native names, shown in the language switch in every language. */
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", de: "Deutsch" };

/** Region tags for number and date formats (Intl): 24-hour time and day-month order in both languages. */
export const INTL_TAGS: Record<Locale, string> = { en: "en-GB", de: "de-DE" };

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** The best supported language for language tags in order of preference (navigator.languages, Accept-Language). */
export function matchLocale(tags: readonly string[]): Locale {
  for (const tag of tags) {
    const base = tag.trim().toLowerCase().split(/[-_]/)[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}

/** Language tags of an Accept-Language header, most preferred first. */
export function parseAcceptLanguage(header: string | null | undefined): string[] {
  if (!header) return [];
  return header
    .split(",")
    .map((part, i) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.map((p) => p.trim()).find((p) => p.startsWith("q="));
      const weight = q ? Number(q.slice(2)) : 1;
      return { tag: tag.trim(), weight: Number.isFinite(weight) ? weight : 0, i };
    })
    .filter((l) => l.tag && l.tag !== "*" && l.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.i - b.i)
    .map((l) => l.tag);
}

/** The preference stored in the cookie value ("auto" if missing or unknown). */
export function preferenceFromCookie(value: string | null | undefined): LocalePreference {
  return isLocale(value) ? value : "auto";
}
