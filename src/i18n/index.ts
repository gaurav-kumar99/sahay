import { en } from "./en";
import { hi } from "./hi";
import { bn } from "./bn";
import { Translations, UiLocale } from "./types";

export const TRANSLATIONS: Record<UiLocale, Translations> = {
  en,
  hi,
  bn,
};

export function getTranslations(locale: UiLocale): Translations {
  return TRANSLATIONS[locale] ?? en;
}

export type { Translations, UiLocale };
