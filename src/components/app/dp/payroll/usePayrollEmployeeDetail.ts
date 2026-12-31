import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { PayrollEntryRow, PayrollPaymentRow, PayrollWeeklyRow } from "./types";
import { employeeOrderCommission } from "@/lib/payroll-activity";
import { normalizeLavaJatoItems, fetchItemPriceLookups, orderServiceValue } from "@/lib/lavajato-item-values";
import { decorateLavaJatoItems, distributeWasherCommissionToItems } from "@/lib/lavajato-item-display";

export interface PayrollBonusRow {
  id: string;
  competencia: string | null;
  descricao: string | null;
  valor: number;
  tipo: string | null;
  observacao: string | null;
  created_at: string;
}

export interface BankAccountRow {
  id: string;
  banco: string;
  conta: string;
  agencia: string | null;
  tipo_conta: string | null;
}

export interface PayrollEmployeeDetail {
  entries: PayrollEntryRow[];
  payments: PayrollPaymentRow[];
  weekly: PayrollWeeklyRow[];
  bonuses: PayrollBonusRow[];
  bankAccounts: BankAccountRow[];
  profiles: Record<string, string>;
}

const PAGE = 500;

/** Primeiro dia do mês seguinte a "YYYY-MM" (ex.: "2026-02" -> "2026-03-01"). */
function nextMonthStart(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const year = m === 12 ? y + 1 : y;
  const month = m === 12 ? 1 : m + 1;
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

async function fetchEntries(companyId: string, employeeId: string, start: string, end: string) {
  const rows: PayrollEntryRow[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabase
      .from("payroll_entries")
      .select("*")
      .eq("company_id", companyId)
      .eq("employee_id", employeeId)
      .gte("ano_mes", start)
      .lte("ano_mes", end)
      .order("ano_mes", { ascending: false })
      .order("id")
      .range(offset, offset + PAGE - 1);
    if (error) throw error;
    rows.push(...((data || []) as unknown as PayrollEntryRow[]));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

async function fetchPayments(companyId: string, entryIds: string[]) {
  const rows: PayrollPaymentRow[] = [];
  for (let i = 0; i < entryIds.length; i += 100) {
    const chunk = entryIds.slice(i, i + 100);
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await supabase
        .from("company_financial_transactions")
        .select(
          "id,payroll_entry_id,valor,status,data_pagamento,forma_pagamento,observacao,comprovante_url,bank_account_id,created_by",
        )
        .eq("company_id", companyId)
        .in("payroll_entry_id", chunk)
        .eq("status", "pago")
        .order("data_pagamento", { ascending: false })
        .order("id")
        .range(offset, offset + PAGE - 1);
      if (error) throw error;
      rows.push(...((data || []) as unknown as PayrollPaymentRow[]));
      if (!data || data.length < PAGE) break;
    }
  }
  rows.sort(
    (a, b) =>
      (b.data_pagamento || "").localeCompare(a.data_pagamento || "") || a.id.localeCompare(b.id),
  );
  return rows;
}

/** Data (YYYY-MM-DD) em Brasília a partir de um timestamp ISO. */
function brasiliaDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/** Segunda-feira (YYYY-MM-DD) da semana de uma data YYYY-MM-DD. */
function mondayOf(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const dow = date.getUTCDay(); // 0 = domingo
  const diff = dow === 0 ? -6 : 1 - dow;
  date.setUTCDate(date.getUTCDate() + diff);
  return date.toISOString().slice(0, 10);
}

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Monta as comissões semanais a partir das lavagens concluídas do funcionário no período,
 * agrupadas por semana (segunda a domingo). Usado para completar semanas que ainda não têm
 * lançamento salvo em rh_weekly_payments, para a aba "Comissões semanais" nunca ficar vazia
 * enquanto houver lavagens com comissão.
 */
async function buildWeeklyFromLavaJato(
  companyId: string,
  employeeId: string,
  start: string,
  end: string,
): Promise<PayrollWeeklyRow[]> {
  const rows: any[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await (supabase as any)
      .from("lavajato_orders")
      .select(
        "id, fim_at, total, subtotal, washer_employee_id, washer_name, washer_commission_percent, washer_commission_amount, lavajato_order_items(id, tipo, nome, quantidade, preco_unitario, total, service_id, addon_id, executor_employee_id, executor_name, executor_commission_percent, executor_commission_amount)",
      )
      .eq("company_id", companyId)
      .in("status", ["aguardando_retirada", "finalizada"])
      .gte("fim_at", `${start}-01T00:00:00-03:00`)
      .lt("fim_at", `${nextMonthStart(end)}T00:00:00-03:00`)
      .order("fim_at")
      .order("id")
      .range(offset, offset + PAGE - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }

  // Preços cadastrados dos serviços/adicionais: recupera o valor real quando o item veio zerado.
  const allItems = rows.flatMap((o: any) => (Array.isArray(o.lavajato_order_items) ? o.lavajato_order_items : []));
  const { servicePrices, addonPrices } = await fetchItemPriceLookups(supabase, allItems);

  const byWeek = new Map<string, { commission: number; count: number; services: number }>();
  rows.forEach((order) => {
    const items: any[] = decorateLavaJatoItems(
      distributeWasherCommissionToItems(
        order,
        normalizeLavaJatoItems(
          Array.isArray(order.lavajato_order_items) ? order.lavajato_order_items : [],
          servicePrices,
          addonPrices,
        ),
      ),
    );
    // Comissão do funcionário: cabeçalho da lavagem (quando ele é o lavador) + adicionais
    // em que ele foi o executor. Usa o cálculo oficial e, se vier zerado, o valor do banco.
    let commission = Number(employeeOrderCommission(order, employeeId)) || 0;
    if (commission <= 0) {
      if (order.washer_employee_id === employeeId) {
        commission += Number(order.washer_commission_amount ?? 0) || 0;
      }
      items.forEach((it) => {
        if (it.executor_employee_id === employeeId && it.executor_employee_id !== order.washer_employee_id) {
          commission += Number(it.executor_commission_amount ?? 0) || 0;
        }
      });
    }
    if (commission <= 0) return;
    const day = brasiliaDate(order.fim_at);
    if (!day) return;
    const weekStart = mondayOf(day);
    const current = byWeek.get(weekStart) || { commission: 0, count: 0, services: 0 };
    current.commission = Math.round((current.commission + commission) * 100) / 100;
    current.count += 1;
    // Valor dos serviços da lavagem: total da ordem, subtotal ou soma dos itens já normalizados.
    const orderValue = orderServiceValue(order, items);
    current.services = Math.round((current.services + orderValue) * 100) / 100;
    byWeek.set(weekStart, current);
  });

  return Array.from(byWeek.entries())
    .map(([weekStart, info]) => ({
      id: `lavajato-${weekStart}`,
      week_start: weekStart,
      week_end: addDaysYmd(weekStart, 6),
      diaria_days: 0,
      diaria_amount: 0,
      commission_amount: info.commission,
      extra_amount: 0,
      discount_amount: 0,
      total_amount: info.commission,
      status: "pendente",
      paid_at: null,
      payment_method: null,
      notes: `Calculado pelas lavagens concluídas (${info.count} lavagem(ns) · serviços ${info.services.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })})`,
      orders_count: info.count,
      services_total: info.services,
    }))
    .sort((a, b) => b.week_start.localeCompare(a.week_start));
}

async function fetchWeekly(companyId: string, employeeId: string, start: string, end: string) {
  // week_start é DATE: usa intervalo [primeiro dia do mês inicial, primeiro dia do mês seguinte)
  // para nunca montar datas inválidas como "2026-02-31". Começa 6 dias antes para pegar a
  // semana que começa no mês anterior e termina dentro do mês selecionado.
  const { data, error } = await (supabase as any)
    .from("rh_weekly_payments")
    .select(
      "id,week_start,week_end,diaria_days,diaria_amount,commission_amount,extra_amount,discount_amount,total_amount,status,paid_at,payment_method,notes",
    )
    .eq("company_id", companyId)
    .eq("employee_id", employeeId)
    .gte("week_start", addDaysYmd(`${start}-01`, -6))
    .lt("week_start", nextMonthStart(end))
    .order("week_start", { ascending: false });
  if (error) throw error;
  const saved = (data || []) as PayrollWeeklyRow[];
  // Completa com as semanas calculadas pelas lavagens que ainda não têm lançamento salvo e
  // enriquece os lançamentos salvos com a quantidade de lavagens e o valor dos serviços da
  // semana (dados que não ficam gravados em rh_weekly_payments).
  const computed = await buildWeeklyFromLavaJato(companyId, employeeId, start, end);
  const computedByWeek = new Map(computed.map((w) => [w.week_start, w]));
  const enriched = saved.map((w) => {
    const calc = computedByWeek.get(w.week_start);
    if (!calc) return w;
    return {
      ...w,
      orders_count: calc.orders_count,
      services_total: calc.services_total,
      notes: w.notes || calc.notes,
    };
  });
  const savedWeeks = new Set(saved.map((w) => w.week_start));
  const missing = computed.filter((w) => !savedWeeks.has(w.week_start));
  return [...enriched, ...missing].sort((a, b) => b.week_start.localeCompare(a.week_start));
}

async function fetchBonuses(companyId: string, employeeId: string, start: string, end: string) {
  const { data, error } = await supabase
    .from("employee_bonuses")
    .select("id,competencia,descricao,valor,tipo,observacao,created_at")
    .eq("company_id", companyId)
    .eq("employee_id", employeeId)
    .gte("competencia", start)
    .lte("competencia", end)
    .order("competencia", { ascending: false });
  if (error) throw error;
  return (data || []) as unknown as PayrollBonusRow[];
}

async function fetchBankAccounts(companyId: string) {
  const { data, error } = await supabase
    .from("company_bank_accounts")
    .select("id,banco,conta,agencia,tipo_conta")
    .eq("company_id", companyId)
    .order("banco");
  if (error) throw error;
  return (data || []) as unknown as BankAccountRow[];
}

async function fetchProfiles(ids: string[]) {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (!unique.length) return {};
  const { data, error } = await supabase
    .from("profiles")
    .select("id,full_name,display_name")
    .in("id", unique);
  if (error) throw error;
  const map: Record<string, string> = {};
  (data || []).forEach((p: any) => {
    map[String(p.id)] = p.display_name || p.full_name || "Usuário";
  });
  return map;
}

/** Executa uma consulta opcional sem derrubar o painel inteiro se ela falhar. */
async function optional<T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    console.warn(`[payroll-detail] falha ao carregar ${label}:`, err);
    return fallback;
  }
}

export const usePayrollEmployeeDetail = (
  companyId: string,
  employeeId: string,
  start: string,
  end: string,
  enabled: boolean,
) =>
  useQuery({
    queryKey: ["payroll-payment-detail", companyId, employeeId, start, end],
    enabled,
    retry: 1,
    queryFn: async (): Promise<PayrollEmployeeDetail> => {
      const entries = await fetchEntries(companyId, employeeId, start, end);
      const entryIds = entries.map((e) => e.id);
      const [payments, weekly, bonuses, bankAccounts] = await Promise.all([
        optional("pagamentos", () => (entryIds.length ? fetchPayments(companyId, entryIds) : Promise.resolve([])), []),
        optional("pagamentos semanais", () => fetchWeekly(companyId, employeeId, start, end), []),
        optional("benefícios", () => fetchBonuses(companyId, employeeId, start, end), []),
        optional("contas bancárias", () => fetchBankAccounts(companyId), []),
      ]);
      const profiles = await optional(
        "responsáveis",
        () => fetchProfiles(payments.map((p) => String(p.created_by || "")).filter(Boolean)),
        {},
      );
      return { entries, payments, weekly, bonuses, bankAccounts, profiles };
    },
  });
