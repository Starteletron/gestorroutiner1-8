import pt from "./pt";
import en from "./en";
import zh from "./zh";
import type { TranslationKeys } from "./pt";

export type Language = "pt" | "en" | "zh";

const translations: Record<Language, TranslationKeys> = { pt, en, zh };

export const getTranslations = (lang: Language): TranslationKeys => {
  return translations[lang] || translations.pt;
};

export const LANGUAGE_OPTIONS: Array<{ value: Language; label: string; flag: string }> = [
  { value: "pt", label: "Português", flag: "🇧🇷" },
  { value: "en", label: "English", flag: "🇺🇸" },
  { value: "zh", label: "中文", flag: "🇨🇳" },
];

export type { TranslationKeys };
