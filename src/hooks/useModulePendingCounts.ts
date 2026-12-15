import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface ModulePendingCounts {
  impostos: number;
  logistica: number;
  gestao_pedidos: number;
  gestao_armazem: number;
  demandas: number;
  solicitacoes: number;
  financeiro: number;
  retirada_pendente: number;
}

/**
 * Fetches pending item counts for each client module.
 * Returns a map of module path → pending count.
 */
export function useModulePendingCounts(companyId: string | undefined, userId: string | undefined) {
  return useQuery<ModulePendingCounts>({
    queryKey: ["module-pending-counts", companyId, userId],
    queryFn: async () => {
      if (!companyId) return defaultCounts();

      const [
        taxesRes,
        deliveriesPendingRes,
        ordersPendingRes,
        warehousePendingRes,
        demandsRes,
        solicitacoesRes,
        retiradaPendenteRes,
        financeiroRes,
      ] = await Promise.all([
        // Impostos: taxes with guia but not paid
        supabase
          .from("company_tax_documents")
          .select("id", { count: "exact", head: true })
          .eq("company_id", companyId)
          .not("guia_url", "is", null)
          .eq("pago", false)
          .or("sem_imposto.is.null,sem_imposto.eq.false")
          .eq("client_informed_payment", false),

        // Logística: anything not concluded (not entregue/cancelada/retirado)
        supabase
          .from("pdv_deliveries")
          .select("id", { count: "exact", head: true })
          .eq("company_id", companyId)
          .not("status", "in", '("entregue","cancelada","retirado")'),

        // Gestão de Pedidos: store orders pending
        supabase
          .from("store_orders")
          .select("id", { count: "exact", head: true })
          .eq("company_id", companyId)
          .eq("status", "pendente"),

        // Gestão de Armazém: "autorização de retirada pra fazer"
        supabase
          .from("store_orders")
          .select("id", { count: "exact", head: true })
          .eq("company_id", companyId)
          .eq("forma_entrega", "retirada")
          .eq("retirada_ordem_criada", false)
          .neq("status", "cancelado"),

        // Demandas: open demands (pendente or em_andamento)
        supabase
          .from("company_demands")
          .select("id", { count: "exact", head: true })
          .eq("company_id", companyId)
          .in("status", ["pendente", "em_andamento"]),

        // Solicitações: open requests
        supabase
          .from("client_requests")
          .select("id", { count: "exact", head: true })
          .eq("company_id", companyId)
          .in("status", ["aberto", "em_andamento"]),

        // Retirada pendente (for other UI parts) - only truly pending orders
        supabase
          .from("store_orders")
          .select("id", { count: "exact", head: true })
          .eq("company_id", companyId)
          .eq("forma_entrega", "retirada")
          .eq("retirada_ordem_criada", false)
          .eq("status", "pendente"),

        // Financeiro: notes not emitted
        supabase
          .from("store_orders")
          .select("id", { count: "exact", head: true })
          .eq("company_id", companyId)
          .neq("status", "nf_emitida")
          .neq("status", "cancelado"),
      ]);

      return {
        impostos: taxesRes.count ?? 0,
        logistica: deliveriesPendingRes.count ?? 0,
        gestao_pedidos: ordersPendingRes.count ?? 0,
        gestao_armazem: warehousePendingRes.count ?? 0,
        demandas: demandsRes.count ?? 0,
        solicitacoes: solicitacoesRes.count ?? 0,
        financeiro: financeiroRes.count ?? 0,
        retirada_pendente: retiradaPendenteRes.count ?? 0,
      };
    },
    enabled: !!companyId,
    refetchInterval: 60000, // refresh every minute
  });
}

function defaultCounts(): ModulePendingCounts {
  return {
    impostos: 0,
    logistica: 0,
    gestao_pedidos: 0,
    gestao_armazem: 0,
    demandas: 0,
    solicitacoes: 0,
    financeiro: 0,
    retirada_pendente: 0,
  };
}
