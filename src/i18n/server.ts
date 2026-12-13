import { cookies, headers } from "next/headers";
import { LOCALE_COOKIE, matchLocale, parseAcceptLanguage, preferenceFromCookie, type LocaleInfo } from "./config";
import { messages, type Messages } from "./messages";

/** The request's language: the one chosen in the settings (cookie), else the browser's (Accept-Language). */
export async function getLocaleInfo(): Promise<LocaleInfo> {
  const preference = preferenceFromCookie((await cookies()).get(LOCALE_COOKIE)?.value);
  if (preference !== "auto") return { locale: preference, preference };
  return { locale: matchLocale(parseAcceptLanguage((await headers()).get("accept-language"))), preference };
}

/** The texts in the request's language (server components, route handlers). */
export async function getMessages(): Promise<Messages> {
  return messages[(await getLocaleInfo()).locale];
}
