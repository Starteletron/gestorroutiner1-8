import { ptBR, enUS, zhCN } from "date-fns/locale";
import type { Language } from "@/i18n";

const localeMap = {
  pt: ptBR,
  en: enUS,
  zh: zhCN,
};

export const getDateLocale = (lang: Language) => localeMap[lang] || ptBR;
