import { useEffect } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { SyncJob, SyncJobItem } from "@/lib/sefaz-sync";

const db = () => supabase as any;

type SefazSyncChannel = ReturnType<typeof supabase.channel>;

/**
 * Inscrição ÚNICA e compartilhada no Realtime para a tabela `sefaz_sync_jobs`.
 *
 * Por que existe este gerenciador:
 * - O Supabase Realtime não permite registrar callbacks `postgres_changes` depois de
 *   `.subscribe()` (erro: "cannot add 'postgres_changes' callbacks ... after 'subscribe()'").
 * - `supabase.channel(topico)` devolve o canal JÁ EXISTENTE quando o tópico se repete.
 *   Como vários componentes da Central SEFAZ usam `useSefazSyncJobs` ao mesmo tempo
 *   (CentralSefaz, SefazSyncHistoryTab, SefazSyncDialog, FiscalMovementNotice) e o React
 *   remonta efeitos (StrictMode / troca de rota), o segundo hook recebia o mesmo canal
 *   já inscrito e tentava adicionar um novo listener → erro de montagem da página.
 *
 * Solução: um único canal por ciclo de vida, com o listener registrado ANTES do
 * `.subscribe()`, compartilhado por contagem de referência (refCount). O canal só é
 * removido quando o último componente que o utiliza é desmontado. Cada novo ciclo de
 * vida usa um tópico próprio, evitando colidir com um canal antigo ainda em remoção.
 */
let refCount = 0;
let channel: SefazSyncChannel | null = null;
let channelSeq = 0;
let activeQueryClient: QueryClient | null = null;

function acquireSefazSyncChannel(queryClient: QueryClient): void {
  activeQueryClient = queryClient;
  refCount += 1;
  if (channel) return;

  channelSeq += 1;
  const topic = channelSeq === 1 ? "sefaz-sync-jobs-all" : `sefaz-sync-jobs-all-${channelSeq}`;

  // Todos os listeners são registrados ANTES do .subscribe().
  channel = supabase
    .channel(topic)
    .on("postgres_changes", { event: "*", schema: "public", table: "sefaz_sync_jobs" }, () => {
      activeQueryClient?.invalidateQueries({ queryKey: ["sefaz-sync-jobs"] });
    })
    .subscribe();
}

function releaseSefazSyncChannel(): void {
  refCount = Math.max(0, refCount - 1);
  if (refCount > 0) return;
  const current = channel;
  channel = null;
  if (current) void supabase.removeChannel(current);
}

/** Mantém o cache das sincronizações atualizado em tempo real (canal compartilhado). */
function useSefazSyncRealtime(): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    acquireSefazSyncChannel(queryClient);
    return () => releaseSefazSyncChannel();
  }, [queryClient]);
}

/** Sincronizações manuais da Central SEFAZ, com atualização em tempo real. */
export function useSefazSyncJobs(companyId?: string | null, limit = 50) {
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

  useSefazSyncRealtime();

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
