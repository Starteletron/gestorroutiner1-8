import { useEffect } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Mantém o cache consistente entre usuários simultâneos.
 * Em vez de cada tela ficar consultando o banco periodicamente (polling),
 * ouvimos as alterações via Realtime e invalidamos apenas as chaves afetadas.
 *
 * O canal é único e compartilhado (contagem de referência): o Supabase devolve o
 * mesmo canal quando o tópico se repete, e registrar listeners depois de
 * `.subscribe()` lança erro. Assim, todos os listeners são registrados antes do
 * `.subscribe()` e o canal só é removido quando o último consumidor desmonta.
 */
let refCount = 0;
let channel: ReturnType<typeof supabase.channel> | null = null;
let seq = 0;
let activeQueryClient: QueryClient | null = null;

function acquire(qc: QueryClient): void {
  activeQueryClient = qc;
  refCount += 1;
  if (channel) return;

  seq += 1;
  const topic = seq === 1 ? "cache-sync" : `cache-sync-${seq}`;

  channel = supabase
    .channel(topic)
    .on("postgres_changes", { event: "*", schema: "public", table: "products" }, () => {
      activeQueryClient?.invalidateQueries({ queryKey: ["products"] });
      activeQueryClient?.invalidateQueries({ queryKey: ["product-detail"] });
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "stock_movements" }, () => {
      activeQueryClient?.invalidateQueries({ queryKey: ["stock-movements"] });
      activeQueryClient?.invalidateQueries({ queryKey: ["products"] });
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "warehouse_expeditions" }, () => {
      activeQueryClient?.invalidateQueries({ queryKey: ["expeditions"] });
    })
    .subscribe();
}

function release(): void {
  refCount = Math.max(0, refCount - 1);
  if (refCount > 0) return;
  const current = channel;
  channel = null;
  if (current) void supabase.removeChannel(current);
}

export function useRealtimeCacheSync() {
  const qc = useQueryClient();

  useEffect(() => {
    acquire(qc);
    return () => release();
  }, [qc]);
}

export default useRealtimeCacheSync;
