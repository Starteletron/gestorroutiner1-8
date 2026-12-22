import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  SERVICE_CATALOG_COLS,
  isServiceEnabledForPdv,
  serviceToPdvItem,
  type PdvServiceItem,
  type ServiceCatalogRow,
} from "@/lib/pdv-service-catalog";

/**
 * Serviços do catálogo (`service_catalog`) disponíveis para venda no PDV e
 * para orçamentos (Cotações).
 *
 * - Somente serviços ATIVOS.
 * - Entram os serviços com módulo "vendas"/"pdv"/"cotacoes"/"area_cliente"
 *   habilitado ou sem restrição de módulos.
 * - Já vêm normalizados no formato de item pesquisável do PDV
 *   (`is_service: true`, `service_catalog_id`, `stock_quantity` ilimitado).
 */
export function usePdvServices(companyId?: string | null, enabled = true) {
  const { data: services = [], isLoading } = useQuery({
    queryKey: ["pdv-services", companyId],
    enabled: !!companyId && enabled,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("service_catalog" as any)
        .select(SERVICE_CATALOG_COLS)
        .eq("company_id", companyId!)
        .eq("active", true)
        .order("name");
      if (error) throw error;
      return ((data || []) as unknown as ServiceCatalogRow[]).filter((s) => isServiceEnabledForPdv(s));
    },
  });

  const serviceItems = useMemo<PdvServiceItem[]>(
    () => (services as ServiceCatalogRow[]).map((s) => serviceToPdvItem(s)),
    [services],
  );

  return { services: services as ServiceCatalogRow[], serviceItems, isLoading };
}

export default usePdvServices;
