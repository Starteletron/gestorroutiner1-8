import { createContext, useContext, useState, useEffect, ReactNode } from "react";

type Theme = "light" | "dark";

interface ClientThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  isDark: boolean;
}

const ClientThemeContext = createContext<ClientThemeContextType | undefined>(undefined);

export const ClientThemeProvider = ({ children }: { children: ReactNode }) => {
  const [theme, setTheme] = useState<Theme>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("client-theme");
      return (saved as Theme) || "dark";
    }
    return "dark";
  });

  useEffect(() => {
    localStorage.setItem("client-theme", theme);
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  return (
    <ClientThemeContext.Provider value={{ theme, setTheme, toggleTheme, isDark: theme === "dark" }}>
      {children}
    </ClientThemeContext.Provider>
  );
};

/** Forces a specific theme for a subtree (e.g. PDV always dark) without persisting. */
export const ClientThemeOverride = ({ theme, children }: { theme: Theme; children: ReactNode }) => {
  const value: ClientThemeContextType = {
    theme,
    setTheme: () => {},
    toggleTheme: () => {},
    isDark: theme === "dark",
  };
  return <ClientThemeContext.Provider value={value}>{children}</ClientThemeContext.Provider>;
};

export const useClientTheme = () => {
  const context = useContext(ClientThemeContext);
  if (!context) {
    // Return safe defaults when used outside ClientThemeProvider (e.g. internal modules)
    return { theme: "light" as Theme, setTheme: () => {}, toggleTheme: () => {}, isDark: false };
  }
  return context;
};
