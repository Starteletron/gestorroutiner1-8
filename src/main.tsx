import React, { useEffect } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import ErrorBoundary from "./components/ErrorBoundary";
import "./index.css";
import "@fontsource/outfit/400.css";
import "@fontsource/outfit/500.css";
import "@fontsource/outfit/600.css";
import "@fontsource/outfit/700.css";
import "@fontsource/figtree/400.css";
import "@fontsource/figtree/500.css";
import "@fontsource/figtree/600.css";
import "@fontsource/sora/600.css";
import "@fontsource/sora/700.css";
import "@fontsource/manrope/400.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/600.css";
import { setupChunkErrorRecovery, setupServiceWorkerAutoUpdate } from "./lib/pwa-update";

// Recupera automaticamente de cache antigo / chunk ausente (tela branca)
setupChunkErrorRecovery();
// Atualiza o service worker sozinho e recarrega quando houver versão nova
setupServiceWorkerAutoUpdate();

/** Marca que o React montou de fato (usado pelo watchdog anti-tela-branca do index.html). */
const BootReady = ({ children }: { children: React.ReactNode }) => {
  useEffect(() => {
    document.getElementById("root")?.setAttribute("data-app-ready", "true");
  }, []);
  return <>{children}</>;
};

const container = document.getElementById("root");

if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <ErrorBoundary>
        <BootReady>
          <App />
        </BootReady>
      </ErrorBoundary>
    </React.StrictMode>
  );
}
