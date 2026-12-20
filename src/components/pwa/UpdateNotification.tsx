import { useEffect, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { reloadBypassingCache, syncLatestAppVersion } from "@/lib/pwa-update";

/**
 * Aviso de nova versão do sistema.
 * A atualização é aplicada automaticamente (sem precisar de Ctrl+Shift+R):
 * o service worker pendente é ativado e a página recarrega sozinha.
 */
export const UpdateNotification = () => {
  const [show, setShow] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const autoReloadTimer = useRef<number | null>(null);
  const autoReloadedRef = useRef(false);

  useEffect(() => {
    const handleUpdate = (event?: Event) => {
      const worker = event instanceof CustomEvent
        ? (event.detail?.worker as ServiceWorker | undefined)
        : undefined;
      if (worker) setWaitingWorker(worker);
      setShow(true);
      toast.info("Atualizando para a nova versão...", {
        description: "O sistema será recarregado automaticamente em instantes.",
        duration: 4000,
      });

      // Evita ciclos: só recarrega sozinho uma vez por sessão.
      if (autoReloadedRef.current) return;
      autoReloadedRef.current = true;

      // Ativa o service worker pendente e recarrega sozinho
      if (autoReloadTimer.current) window.clearTimeout(autoReloadTimer.current);
      autoReloadTimer.current = window.setTimeout(() => {
        if (worker) {
          try {
            worker.postMessage({ type: "SKIP_WAITING" });
          } catch {
            // ignorar
          }
        }
        void syncLatestAppVersion();
      }, 1200);
    };

    window.addEventListener("app-update-available", handleUpdate);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (reg && reg.waiting) {
            setWaitingWorker(reg.waiting);
            handleUpdate();
          }
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener("app-update-available", handleUpdate);
      if (autoReloadTimer.current) window.clearTimeout(autoReloadTimer.current);
    };
  }, []);

  const applyUpdate = () => {
    if (waitingWorker) {
      try {
        waitingWorker.postMessage({ type: "SKIP_WAITING" });
      } catch {
        // ignorar
      }
    }
    // Recarrega ignorando o cache antigo (equivalente ao Ctrl+Shift+R)
    reloadBypassingCache();
  };

  if (!show) return null;

  return (
    <div className="fixed bottom-20 right-4 z-[9999] max-w-sm w-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-lg shadow-2xl p-4 animate-in fade-in slide-in-from-bottom-4 duration-300">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-blue-500 animate-spin-slow" />
            Nova Atualização
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
            Uma nova versão do sistema foi publicada. Estamos atualizando automaticamente para você.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShow(false)}
          aria-label="Fechar aviso de atualização"
          className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-white/5">
        <button
          type="button"
          onClick={applyUpdate}
          className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
        >
          <RefreshCw className="h-4 w-4" />
          Atualizar agora
        </button>
      </div>
    </div>
  );
};
