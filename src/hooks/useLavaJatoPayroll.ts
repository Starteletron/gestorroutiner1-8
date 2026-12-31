import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { lavaJatoPayByEmployee, type PayrollOrder } from "@/lib/payroll-rules";

const PAGE = 500;

/** Lavagens concluídas no mês (YYYY-MM, horário de Brasília), com as comissões já calculadas pelo banco. */
export const fetchLavaJatoMonthOrders = async (companyId: string, month: string): Promise<PayrollOrder[]> => {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const rows: PayrollOrder[] = [];
  // Paginado com ordem estável: o limite de linhas da API não pode esconder comissões.
  for (let page = 0; ; page++) {
    const { data, error } = await (supabase as any)
      .from("lavajato_orders")
      .select("id, fim_at, washer_employee_id, washer_name, washer_commission_amount, lavajato_order_items(id, tipo, executor_employee_id, executor_name, executor_commission_amount)")
      .eq("company_id", companyId)
      .in("status", ["aguardando_retirada", "finalizada"])
      .gte("fim_at", `${month}-01T00:00:00-03:00`)
      .lt("fim_at", `${next}-01T00:00:00-03:00`)
      .order("fim_at")
      .order("id")
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (error) throw error;
    rows.push(...((data || []) as PayrollOrder[]));
    if (!data || data.length < PAGE) break;
  }
  return rows;
};

export type LavaJatoPayMap = ReturnType<typeof lavaJatoPayByEmployee>;

/**
 * Comissões e diárias do Lava-Jato já calculadas para o mês.
 * A folha usa este hook para preencher tudo sozinha, sem botão de "puxar".
 */
export const useLavaJatoMonthPay = (companyId: string | undefined, month: string, enabled = true) =>
  useQuery({
    queryKey: ["lavajato-month-pay", companyId, month],
    enabled: !!companyId && !!month && enabled,
    staleTime: 60_000,
    queryFn: async (): Promise<LavaJatoPayMap> =>
      lavaJatoPayByEmployee(await fetchLavaJatoMonthOrders(companyId!, month)),
  });

/** A empresa usa o Lava-Jato? Decide se a folha preenche as comissões de lá automaticamente. */
export const useCompanyHasLavaJato = (companyId?: string) =>
  useQuery({
    queryKey: ["company-has-lavajato", companyId],
    enabled: !!companyId,
    queryFn: async () => {
      const { data, error } = await supabase.from("lavajato_settings").select("id").eq("company_id", companyId!).limit(1);
      if (error) throw error;
      return (data || []).length > 0;
    },
  });
