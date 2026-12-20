import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { SyncJob, SyncJobItem } from "@/lib/sefaz-sync";

const db = () => supabase as any;

/** Sincronizações manuais da Central SEFAZ, com atualização em tempo real. */
export function useSefazSyncJobs(companyId?: string | null, limit = 50) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["sefaz-sync-jobs", companyId ?? "all", limit],
    queryFn: async () => {
      let q = db().from("sefaz_sync_jobs").select("*").order("created_at", { ascending: false }).limit(limit);
      if (companyId) q = q.eq("company_id", companyId);
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return (data ?? []) as SyncJob[];
    },
  });

  useEffect(() => {
    const channel = supabase
      .channel(`sefaz-sync-jobs-${companyId ?? "all"}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "sefaz_sync_jobs" }, () => {
        queryClient.invalidateQueries({ queryKey: ["sefaz-sync-jobs"] });
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [companyId, queryClient]);

  return query;
}

/** Itens (documentos) de uma sincronização específica. */
export function useSefazSyncItems(jobId?: string | null) {
  return useQuery({
    queryKey: ["sefaz-sync-items", jobId],
    enabled: !!jobId,
    queryFn: async () => {
      const { data, error } = await db().from("sefaz_sync_job_items")
        .select("*").eq("job_id", jobId).order("created_at", { ascending: true }).limit(500);
      if (error) throw new Error(error.message);
      return (data ?? []) as SyncJobItem[];
    },
  });
}

/** Execução ativa (na fila/processando) de uma empresa, se houver. */
export function useActiveSefazSync(companyId?: string | null) {
  const jobs = useSefazSyncJobs(companyId, 10);
  const active = (jobs.data ?? []).find((j) => j.status === "na_fila" || j.status === "aguardando" || j.status === "processando") ?? null;
  return { ...jobs, active };
}
