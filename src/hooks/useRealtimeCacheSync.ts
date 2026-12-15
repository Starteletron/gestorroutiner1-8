import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Mantém o cache consistente entre usuários simultâneos.
 * Em vez de cada tela ficar consultando o banco periodicamente (polling),
 * ouvimos as alterações via Realtime e invalidamos apenas as chaves afetadas.
 */
export function useRealtimeCacheSync() {
  const qc = useQueryClient();

  useEffect(() => {
    const channel = supabase
      .channel("cache-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "products" }, () => {
        qc.invalidateQueries({ queryKey: ["products"] });
        qc.invalidateQueries({ queryKey: ["product-detail"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "stock_movements" }, () => {
        qc.invalidateQueries({ queryKey: ["stock-movements"] });
        qc.invalidateQueries({ queryKey: ["products"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "warehouse_expeditions" }, () => {
        qc.invalidateQueries({ queryKey: ["expeditions"] });
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [qc]);
}

export default useRealtimeCacheSync;
