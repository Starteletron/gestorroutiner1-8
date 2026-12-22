import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { localDB, getMeta, metaKeys, countPending } from "@/lib/offline/db";
import { fullSync, pullCatalog, pushOutbox } from "@/lib/offline/sync";

export type SyncState = "online" | "offline" | "syncing";

interface Options {
  companyId?: string | null;
  /** intervalo do sync automático em ms (padrão 60s) */
  intervalMs?: number;
}

export function useOfflineSync({ companyId, intervalMs = 60000 }: Options) {
  const queryClient = useQueryClient();
  const [isOnline, setIsOnline] = useState<boolean>(() => navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [pending, setPending] = useState(0);
  const [conflicts, setConflicts] = useState(0);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const refreshCounters = useCallback(async () => {
    if (!companyId) return;
    setPending(await countPending(companyId));
    setConflicts(await localDB.conflicts.count());
    setLastSync(await getMeta<string | null>(metaKeys.lastFullSync(companyId), null));
  }, [companyId]);

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  useEffect(() => {
    refreshCounters();
  }, [refreshCounters]);

  const sync = useCallback(
    async (mode: "full" | "push" | "pull" = "full") => {
      if (!companyId || !navigator.onLine || syncing) return null;
      setSyncing(true);
      setLastError(null);
      try {
        const res =
          mode === "push"
            ? { push: await pushOutbox(companyId), pull: null }
            : mode === "pull"
              ? { push: null, pull: await pullCatalog(companyId) }
              : await fullSync(companyId);
        await refreshCounters();
        queryClient.invalidateQueries({ queryKey: ["pdv-products"] });
        queryClient.invalidateQueries({ queryKey: ["pdv-services"] });
        queryClient.invalidateQueries({ queryKey: ["pdv-stock-scope-services"] });
        queryClient.invalidateQueries({ queryKey: ["pdv-sales"] });
        return res;
      } catch (e: any) {
        setLastError(e?.message || "Falha na sincronização");
        return null;
      } finally {
        setSyncing(false);
      }
    },
    [companyId, syncing, refreshCounters, queryClient]
  );

  // sync automático ao voltar a internet e periodicamente
  useEffect(() => {
    if (!companyId) return;
    if (isOnline) sync("full");
    const id = setInterval(() => {
      if (navigator.onLine) sync("full");
    }, intervalMs);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, isOnline, intervalMs]);

  const state: SyncState = syncing ? "syncing" : isOnline ? "online" : "offline";

  return { state, isOnline, syncing, pending, conflicts, lastSync, lastError, sync, refreshCounters };
}
