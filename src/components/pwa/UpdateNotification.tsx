import { useEffect, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { toast } from "sonner";

export const UpdateNotification = () => {
  const [show, setShow] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    // In a real PWA environment, the service worker would trigger this.
    // For this demonstration, we'll check for version updates if applicable.
    
    const handleUpdate = (event?: Event) => {
      const worker = event instanceof CustomEvent
        ? (event.detail?.worker as ServiceWorker | undefined)
        : undefined;
      if (worker) setWaitingWorker(worker);
      setShow(true);
      toast.info("Nova atualização disponível!", {
        description: "Clique no botão 'Atualizar Agora' para carregar a versão mais recente.",
        duration: 10000,
      });
    };

    // Listen for custom event or service worker message
    window.addEventListener("app-update-available", handleUpdate);
    
    // Check if there's a pending update from service worker
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then(reg => {
        if (reg && reg.waiting) {
          setWaitingWorker(reg.waiting);
          handleUpdate();
        }
      });
    }

    return () => window.removeEventListener("app-update-available", handleUpdate);
  }, []);

  const applyUpdate = () => {
    if (!waitingWorker) {
      window.location.reload();
      return;
    }

    const reloadOnActivation = () => window.location.reload();
    navigator.serviceWorker.addEventListener("controllerchange", reloadOnActivation, { once: true });
    waitingWorker.postMessage({ type: "SKIP_WAITING" });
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
            Uma nova versão do sistema foi publicada. Recomendamos atualizar para ter acesso às melhorias e correções.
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
        <p className="text-[11px] text-slate-600 dark:text-zinc-300 leading-relaxed">
          Para carregar a nova versão do sistema, atualize a página usando o atalho:
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-700 dark:text-zinc-200">
          <kbd className="px-2 py-0.5 rounded-md border border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-zinc-800 font-mono font-semibold">
            Ctrl
          </kbd>
          +
          <kbd className="px-2 py-0.5 rounded-md border border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-zinc-800 font-mono font-semibold">
            Shift
          </kbd>
          +
          <kbd className="px-2 py-0.5 rounded-md border border-slate-300 dark:border-zinc-600 bg-slate-100 dark:bg-zinc-800 font-mono font-semibold">
            R
          </kbd>
          <span className="ml-1 text-slate-500 dark:text-zinc-400">(Windows)</span>
        </p>
        <button
          type="button"
          onClick={applyUpdate}
          className="mt-3 inline-flex h-9 w-full items-center justify-center gap-2 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
        >
          <RefreshCw className="h-4 w-4" />
          Atualizar agora
        </button>
      </div>
    </div>
  );
};
