/**
 * Atualização automática do PWA e recuperação de tela branca.
 *
 * Problema corrigido: ao abrir o sistema, o service worker antigo servia um
 * index.html em cache apontando para arquivos JS que já não existiam mais,
 * deixando a tela toda branca até o usuário pressionar Ctrl+Shift+R.
 *
 * Aqui o app:
 *  1. Ativa imediatamente um service worker novo (SKIP_WAITING) e recarrega sozinho.
 *  2. Detecta falhas de carregamento de chunk/asset, limpa o cache do PWA e recarrega.
 */

const RECOVERY_KEY = "lov3-cache-recovery-at";
const RECOVERY_COOLDOWN_MS = 60_000;
/** Evita ciclos de atualização: no máximo 2 recuperações automáticas por sessão. */
const RECOVERY_COUNT_KEY = "lov3-cache-recovery-count";
const MAX_AUTO_RECOVERIES = 2;

const canAutoRecover = (): boolean => {
  try {
    const count = Number(sessionStorage.getItem(RECOVERY_COUNT_KEY) ?? "0");
    if (count >= MAX_AUTO_RECOVERIES) return false;
    sessionStorage.setItem(RECOVERY_COUNT_KEY, String(count + 1));
    return true;
  } catch {
    return true;
  }
};

const CHUNK_ERROR_PATTERN =
  /Loading chunk|Loading CSS chunk|dynamically imported module|Importing a module script failed|Failed to fetch dynamically imported module|error loading dynamically imported module/i;

export const isChunkLoadError = (value: unknown): boolean => {
  if (!value) return false;
  let message = "";
  if (typeof value === "string") {
    message = value;
  } else if (value instanceof Error) {
    message = value.message;
  } else if (typeof value === "object" && value !== null && "message" in value) {
    message = String((value as { message?: unknown }).message ?? "");
  } else {
    message = String(value);
  }
  return CHUNK_ERROR_PATTERN.test(message);
};

const canRecoverNow = (): boolean => {
  try {
    const last = Number(sessionStorage.getItem(RECOVERY_KEY) ?? "0");
    if (Date.now() - last < RECOVERY_COOLDOWN_MS) return false;
    sessionStorage.setItem(RECOVERY_KEY, String(Date.now()));
    return true;
  } catch {
    return true;
  }
};

const unregisterServiceWorkers = async (): Promise<void> => {
  if (!("serviceWorker" in navigator)) return;
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations.map((registration) => registration.unregister().catch(() => false)),
    );
  } catch {
    // Service worker indisponível — ignorar
  }
};

const clearAllCaches = async (): Promise<void> => {
  if (typeof caches === "undefined") return;
  try {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key).catch(() => false)));
  } catch {
    // Cache API indisponível — ignorar
  }
};

export const reloadBypassingCache = (): void => {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("_v", String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
};

/** Remove service workers + caches antigos e recarrega a página (equivalente ao Ctrl+Shift+R). */
export const recoverFromStaleCache = async (): Promise<void> => {
  if (!canRecoverNow()) return;
  if (!canAutoRecover()) return;
  await Promise.all([unregisterServiceWorkers(), clearAllCaches()]);
  reloadBypassingCache();
};

/** Igual ao recoverFromStaleCache, mas sem cooldown (ação explícita do usuário). */
export const forceRecoverFromStaleCache = async (): Promise<void> => {
  try {
    sessionStorage.setItem(RECOVERY_KEY, String(Date.now()));
  } catch {
    // ignorar
  }
  await Promise.all([unregisterServiceWorkers(), clearAllCaches()]);
  reloadBypassingCache();
};

/** Captura erros de carregamento de chunk/asset (inclusive antes do React montar). */
export const setupChunkErrorRecovery = (): void => {
  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    void recoverFromStaleCache();
  });

  window.addEventListener("unhandledrejection", (event) => {
    if (isChunkLoadError(event.reason)) {
      void recoverFromStaleCache();
    }
  });

  window.addEventListener(
    "error",
    (event) => {
      const target = event.target as HTMLElement | null;
      if (target && target.tagName === "SCRIPT") {
        void recoverFromStaleCache();
        return;
      }
      if (target && target.tagName === "LINK") {
        const rel = (target.getAttribute("rel") ?? "").toLowerCase();
        const href = target.getAttribute("href") ?? "";
        if (rel === "modulepreload" || (rel === "stylesheet" && href.includes("/assets/"))) {
          void recoverFromStaleCache();
          return;
        }
      }
      if (isChunkLoadError(event.message)) {
        void recoverFromStaleCache();
      }
    },
    true,
  );
};

let isReloadingForServiceWorker = false;
let pendingActivation = false;

const activateWaitingWorker = (registration: ServiceWorkerRegistration): boolean => {
  if (!registration.waiting) return false;
  try {
    pendingActivation = true;
    registration.waiting.postMessage({ type: "SKIP_WAITING" });
    return true;
  } catch {
    return false;
  }
};

/** Verifica se há uma versão nova publicada e já ativa o service worker pendente. */
export const syncLatestAppVersion = async (): Promise<void> => {
  if (!("serviceWorker" in navigator)) return;

  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      registrations.map(async (registration) => {
        try {
          await registration.update();
          if (activateWaitingWorker(registration)) {
            window.dispatchEvent(new CustomEvent("app-update-available"));
          }
        } catch {
          // Service worker indisponível (ex.: ambiente de desenvolvimento) — ignorar
        }
      }),
    );
  } catch {
    // Ignorar
  }
};

/**
 * Compara o HTML atual (em cache) com o HTML publicado no servidor.
 * Se o bundle principal mudou, o HTML em cache está velho → limpa cache e recarrega.
 */
export const checkForStaleHtml = async (): Promise<void> => {
  if (typeof window === "undefined") return;
  try {
    const currentScript = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    const currentSrc = currentScript?.getAttribute("src") ?? "";
    if (!currentSrc || !currentSrc.includes("/assets/")) return;

    const url = new URL(window.location.href);
    url.searchParams.set("_fresh", String(Date.now()));
    const response = await fetch(url.toString(), { cache: "no-store", headers: { Accept: "text/html" } });
    if (!response.ok) return;
    const html = await response.text();
    const match = html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/i);
    const freshSrc = match?.[1] ?? "";
    if (!freshSrc || !freshSrc.includes("/assets/")) return;

    const normalize = (value: string) => value.replace(/^https?:\/\/[^/]+/i, "").split("?")[0];
    if (normalize(freshSrc) !== normalize(currentSrc)) {
      await recoverFromStaleCache();
    }
  } catch {
    // Sem rede ou bloqueado — ignorar
  }
};

/** Recarrega sozinho quando uma nova versão assume o controle. */
export const setupServiceWorkerAutoUpdate = (): void => {
  if (!("serviceWorker" in navigator)) return;

  const hadController = !!navigator.serviceWorker.controller;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (isReloadingForServiceWorker) return;
    if (!hadController && !pendingActivation) return;
    isReloadingForServiceWorker = true;
    window.location.reload();
  });

  navigator.serviceWorker.addEventListener("message", (event) => {
    const data = event.data as { type?: string } | null;
    if (data?.type === "SW_UPDATED") {
      window.dispatchEvent(new CustomEvent("app-update-available"));
    }
  });

  window.addEventListener("load", () => {
    void syncLatestAppVersion();
    void checkForStaleHtml();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void syncLatestAppVersion();
    }
  });

  window.addEventListener("online", () => {
    void syncLatestAppVersion();
  });

  // Verificação periódica (a cada 5 min) para detectar publicação de nova versão sem recarregar a página.
  window.setInterval(() => {
    if (document.visibilityState === "visible") void syncLatestAppVersion();
  }, 5 * 60_000);
};
