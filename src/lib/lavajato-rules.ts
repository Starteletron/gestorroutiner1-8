import { PaymentMethodOption, toDbPaymentMethod } from "@/lib/payment-methods";

/** Código gravado em lavajato_orders.forma_pagamento_prevista (formas personalizadas viram "outros"). */
export const expectedPaymentCode = (value?: string | null) => toDbPaymentMethod(value);

/**
 * Uma lavagem aberta com forma à vista não pode ser recebida A Prazo (fiado).
 * Ordens antigas sem forma prevista e ordens abertas A Prazo aceitam qualquer forma.
 */
export const paymentMethodsForOrder = (formas: PaymentMethodOption[], prevista?: string | null) =>
  prevista && prevista !== "fiado" ? formas.filter((f) => toDbPaymentMethod(f.value) !== "fiado") : formas;

export interface StageItem {
  id: string;
  tipo: string;
  nome?: string;
  etapa_status?: string | null;
  executor_employee_id?: string | null;
  executor_name?: string | null;
  executor_commission_amount?: number | string | null;
}

/** Adicionais que ainda não têm quem fez — o banco bloqueia iniciar/encerrar a lavagem enquanto houver algum. */
export const addonsWithoutExecutor = (items: StageItem[], chosen: Record<string, string | undefined> = {}) =>
  items.filter((i) => i.tipo === "adicional" && !(chosen[i.id] || i.executor_employee_id));

const isStage = (i: StageItem) => i.tipo === "servico" || i.tipo === "adicional";
export const pendingStages = (items: StageItem[]) => items.filter((i) => isStage(i) && (i.etapa_status || "pendente") === "pendente");
export const runningStage = (items: StageItem[]) => items.find((i) => i.etapa_status === "em_execucao") || null;

export const STAGE_LABEL: Record<string, string> = {
  pendente: "Pendente",
  em_execucao: "Em execução",
  concluida: "Concluída",
};

export interface CommissionOrder {
  washer_employee_id?: string | null;
  washer_name?: string | null;
  washer_commission_amount?: number | string | null;
  lavajato_order_items?: StageItem[];
}

export interface CommissionRow {
  employeeId: string;
  nome: string;
  lavagens: number;
  comissaoLavagens: number;
  comissaoAdicionais: number;
  total: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Soma as comissões já calculadas pelo banco: a do lavador na ordem e a de quem fez cada adicional. */
export const commissionByEmployee = (orders: CommissionOrder[]): CommissionRow[] => {
  const map = new Map<string, CommissionRow>();
  const row = (id: string, nome?: string | null) => {
    let r = map.get(id);
    if (!r) {
      r = { employeeId: id, nome: nome || "—", lavagens: 0, comissaoLavagens: 0, comissaoAdicionais: 0, total: 0 };
      map.set(id, r);
    } else if (r.nome === "—" && nome) r.nome = nome;
    return r;
  };
  orders.forEach((o) => {
    if (o.washer_employee_id) {
      const r = row(o.washer_employee_id, o.washer_name);
      r.lavagens += 1;
      r.comissaoLavagens += Number(o.washer_commission_amount) || 0;
    }
    (o.lavajato_order_items || []).forEach((i) => {
      const amount = Number(i.executor_commission_amount) || 0;
      if (i.tipo === "adicional" && i.executor_employee_id && amount > 0) {
        row(i.executor_employee_id, i.executor_name).comissaoAdicionais += amount;
      }
    });
  });
  return [...map.values()]
    .map((r) => ({
      ...r,
      comissaoLavagens: round2(r.comissaoLavagens),
      comissaoAdicionais: round2(r.comissaoAdicionais),
      total: round2(r.comissaoLavagens + r.comissaoAdicionais),
    }))
    .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
};

/* ------------------------------ Contratos ------------------------------ */

export interface ContractForOrder {
  id: string;
  contract_number?: string | null;
  title?: string | null;
  status?: string | null;
  contract_type?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  payment_term_days?: number | null;
  payment_condition?: string | null;
  service_discount_type?: string | null;
  service_discount_value?: number | string | null;
  items?: Array<{ service_catalog_id?: string | null; unit_price: number | string }>;
}

/** Contrato utilizável numa lavagem: ativo, de venda/convênio e dentro da vigência (datas em AAAA-MM-DD). */
export const isContractAvailable = (c: ContractForOrder | null | undefined, today: string) =>
  !!c && c.status === "ativo" && c.contract_type !== "compra" && !!c.start_date && c.start_date <= today && (!c.end_date || c.end_date >= today);

/** Preço do serviço na lavagem: o valor combinado no contrato quando o serviço está previsto nele; senão o preço normal. */
export const contractServicePrice = (c: ContractForOrder | null | undefined, serviceCatalogId: string | null | undefined, regular: number) => {
  const item = serviceCatalogId ? c?.items?.find((i) => i.service_catalog_id === serviceCatalogId) : null;
  return item ? Math.max(Number(item.unit_price) || 0, 0) : regular;
};

/** Desconto do contrato sobre o subtotal — mesma conta que o banco faz ao trocar o serviço de uma lavagem com contrato. */
export const contractDiscount = (c: ContractForOrder | null | undefined, subtotal: number) => {
  const value = Math.max(Number(c?.service_discount_value) || 0, 0);
  if (c?.service_discount_type === "percentual") return round2((subtotal * Math.min(100, value)) / 100);
  if (c?.service_discount_type === "valor") return Math.min(subtotal, value);
  return 0;
};

/** Serviços ativos que estão previstos no contrato; lista vazia quando o contrato não amarra serviços. */
export const contractServices = <T extends { ativo?: boolean; service_catalog_id?: string | null }>(c: ContractForOrder | null | undefined, services: T[]) =>
  c ? services.filter((s) => s.ativo !== false && !!s.service_catalog_id && !!c.items?.some((i) => i.service_catalog_id === s.service_catalog_id)) : [];
