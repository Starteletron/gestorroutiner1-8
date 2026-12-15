import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HashRouter } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ClientProvider } from "@/contexts/ClientContext";
import { ClientThemeProvider } from "@/contexts/ClientThemeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { TenantProvider } from "@/contexts/TenantContext";
import DesktopPdvRoutes from "@/components/app/DesktopPdvRoutes";

/**
 * Aplicativo desktop: contém APENAS Login + PDV.
 * Build separado (desktop.html) para que o código dos demais módulos
 * do sistema nunca seja distribuído no pacote instalável.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      refetchOnWindowFocus: false,
      networkMode: "always",
    },
    mutations: { networkMode: "always" },
  },
});

const DesktopApp = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <LanguageProvider>
        <ClientThemeProvider>
          <HashRouter>
            <AuthProvider>
              <TenantProvider>
                <ClientProvider>
                  <DesktopPdvRoutes />
                </ClientProvider>
              </TenantProvider>
            </AuthProvider>
          </HashRouter>
          <Toaster />
          <Sonner />
        </ClientThemeProvider>
      </LanguageProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default DesktopApp;
