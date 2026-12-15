import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./AuthContext";
import { getTranslations, type Language, type TranslationKeys } from "@/i18n";

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => Promise<void>;
  t: TranslationKeys;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const fallbackTranslations = getTranslations("pt");

const fallbackContext: LanguageContextType = {
  language: "pt",
  setLanguage: async () => {},
  t: fallbackTranslations,
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  return context ?? fallbackContext;
};

export const LanguageProvider = ({ children }: { children: ReactNode }) => {
  const { profile } = useAuth();
  const [language, setLanguageState] = useState<Language>(() => {
    // Try localStorage first for instant load
    const saved = localStorage.getItem("app_language") as Language;
    return saved && ["pt", "en", "zh"].includes(saved) ? saved : "pt";
  });

  // Sync from profile when it loads
  useEffect(() => {
    if (profile) {
      const profileLang = (profile as any).idioma as Language;
      if (profileLang && ["pt", "en", "zh"].includes(profileLang) && profileLang !== language) {
        setLanguageState(profileLang);
        localStorage.setItem("app_language", profileLang);
      }
    }
  }, [profile]);

  const setLanguage = useCallback(async (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem("app_language", lang);
    
    // Save to DB if logged in
    if (profile?.id) {
      await supabase
        .from("profiles")
        .update({ idioma: lang } as any)
        .eq("id", profile.id);
    }
  }, [profile?.id]);

  const t = getTranslations(language);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
};
