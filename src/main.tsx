import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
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

let isReloadingForServiceWorker = false;

const syncLatestAppVersion = async () => {
  if (!("serviceWorker" in navigator)) return;

  // Nova versão publicada assume o controle → recarrega uma única vez.
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || isReloadingForServiceWorker) return;
    isReloadingForServiceWorker = true;
    window.location.reload();
  });

  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(registrations.map(async (registration) => {
    try {
      await registration.update();
      if (registration.waiting) {
        window.dispatchEvent(new CustomEvent("app-update-available"));
      }
    } catch {
      // Service worker indisponível (ex.: ambiente de desenvolvimento) — ignorar
    }
  }));
};

window.addEventListener("load", () => {
  void syncLatestAppVersion();
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    void syncLatestAppVersion();
  }
});

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);