import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { lavaJatoPayByEmployee, type PayrollOrder } from "@/lib/payroll-rules";
import { normalizeLavaJatoItems, fetchItemPriceLookups, orderServiceValue, type PriceLookup } from "@/lib/lavajato-item-values";

const PAGE = 500;

/**
 * Normaliza os itens da lavagem: o valor do serviço é o `total` gravado no item e, quando ele
 * vier vazio/zero, usa `preco_unitario × quantidade` e, por fim, o preço cadastrado do serviço
 * em `lavajato_services` / `lavajato_addons`. `valor_servico` fica explícito para o detalhamento
 * nunca exibir R$ 0,00 tendo preço.
 */
const normalizeItems = (items: any[], servicePrices: PriceLookup = {}, addonPrices: PriceLookup = {}): any[] =>
  normalizeLavaJatoItems(items, servicePrices, addonPrices);

/**
 * O banco grava a comissão do lavador no cabeçalho da ordem (washer_commission_amount) e só
 * preenche executor_commission_amount nos adicionais. Para o detalhamento mostrar o valor em
 * cada serviço, rateamos a comissão do lavador entre os serviços executados por ele.
 */
const distributeWasherCommission = (
  rows: PayrollOrder[],
  servicePrices: PriceLookup = {},
  addonPrices: PriceLookup = {},
): PayrollOrder[] =>
  rows.map((order: any) => {
    const washerAmount = Number(order.washer_commission_amount ?? 0);
    const washerPercent = Number(order.washer_commission_percent ?? 0);
    const items = normalizeItems(
      Array.isArray(order.lavajato_order_items) ? order.lavajato_order_items : [],
      servicePrices,
      addonPrices,
    );
    const base = {
      ...order,
      lavajato_order_items: items,
      // Valor do serviço da lavagem (faturamento), nunca a comissão.
      valor_servico: orderServiceValue(order, items),
      valor_total: orderServiceValue(order, items),
    };
    if (!items.length || washerAmount <= 0) return base;

    const serviceItems = items.filter(
      (it) =>
        it.tipo === "servico" &&
        Number(it.executor_commission_amount ?? 0) <= 0 &&
        (!it.executor_employee_id || it.executor_employee_id === order.washer_employee_id),
    );
    if (!serviceItems.length) return base;

    const totalService = serviceItems.reduce((sum, it) => sum + Math.max(Number(it.total ?? 0), 0), 0);
    let remaining = washerAmount;
    const shares = new Map<string, number>();
    serviceItems.forEach((it, index) => {
      const isLast = index === serviceItems.length - 1;
      const share = isLast
        ? Math.round(remaining * 100) / 100
        : Math.round((totalService > 0 ? (washerAmount * Math.max(Number(it.total ?? 0), 0)) / totalService : washerAmount / serviceItems.length) * 100) / 100;
      remaining = Math.round((remaining - share) * 100) / 100;
      shares.set(it.id, share);
    });

    return {
      ...base,
      lavajato_order_items: items.map((it) =>
        shares.has(it.id)
          ? {
              ...it,
              executor_employee_id: it.executor_employee_id || order.washer_employee_id || null,
              executor_name: it.executor_name || order.washer_name || null,
              executor_commission_percent: washerPercent,
              executor_commission_amount: shares.get(it.id),
            }
          : it,
      ),
    };
  });

/** Lavagens concluídas no mês (YYYY-MM, horário de Brasília), com as comissões já calculadas pelo banco. */
export const fetchLavaJatoMonthOrders = async (companyId: string, month: string): Promise<PayrollOrder[]> => {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const rows: PayrollOrder[] = [];
  // Paginado com ordem estável: o limite de linhas da API não pode esconder comissões.
  for (let page = 0; ; page++) {
    const { data, error } = await (supabase as any)
      .from("lavajato_orders")
      .select("id, numero, placa, cliente_nome, entrada_at, inicio_at, fim_at, saida_at, status, subtotal, desconto_tipo, desconto_valor, total, washer_employee_id, washer_name, washer_commission_percent, washer_commission_amount, lavajato_order_items(id, tipo, nome, quantidade, preco_unitario, total, service_id, addon_id, executor_employee_id, executor_name, executor_commission_percent, executor_commission_amount)")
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
  // Preços cadastrados dos serviços/adicionais: recupera o valor real quando o item veio zerado.
  const allItems = rows.flatMap((o: any) => (Array.isArray(o.lavajato_order_items) ? o.lavajato_order_items : []));
  const { servicePrices, addonPrices } = await fetchItemPriceLookups(supabase, allItems);
  return distributeWasherCommission(rows, servicePrices, addonPrices);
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
