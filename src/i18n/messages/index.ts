import type { Locale } from "../config";
import { de } from "./de";
import { en } from "./en";

/**
 * All texts of the UI, per language. A text is a string, or a function when it takes values (counts, names):
 * `t.live.songOf(2, 5)`. Plurals and word order are part of each language's function.
 */
export type Messages = typeof en;

export const messages: Record<Locale, Messages> = { en, de };
