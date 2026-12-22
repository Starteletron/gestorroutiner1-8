/** Regras e formatação dos adiantamentos de clientes (customer_advances / customer_advance_usages). */

export interface CustomerAdvance {
  id: string;
  company_id: string;
  customer_id: string | null;
  customer_key: string;
  cliente_nome: string;
  cliente_doc: string | null;
  valor: number;
  data_recebimento: string;
  forma_pagamento: string | null;
  bank_account_id: string | null;
  observacao: string | null;
  comprovante_path: string | null;
  status: string;
  created_at: string;
}

export interface CustomerAdvanceUsage {
  id: string;
  company_id: string;
  advance_id: string;
  operation_id: string;
  valor: number;
  data: string;
  referencia: string | null;
  descricao: string | null;
  status: string;
  estornado_em: string | null;
  created_at: string;
}

export type AdvanceSituation = "com_saldo" | "compensado" | "cancelado";

export const formatBRL = (value: number | null | undefined) =>
  (Number(value) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const onlyDigits = (value?: string | null) => (value || "").replace(/\D/g, "");

/** Formata CPF (11 dígitos) ou CNPJ (14 dígitos); devolve o texto original se não reconhecer. */
export const formatDoc = (value?: string | null) => {
  const raw = (value || "").trim();
  const digits = onlyDigits(raw);
  if (digits.length === 11) {
    return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  }
  if (digits.length === 14) {
    return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  }
  return raw || "—";
};

export const formatDateBr = (value?: string | null) => {
  if (!value) return "—";
  const iso = String(value).slice(0, 10);
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return "—";
  return `${d}/${m}/${y}`;
};

export const todayIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

export const PAYMENT_OPTIONS: { value: string; label: string }[] = [
  { value: "pix", label: "PIX" },
  { value: "dinheiro", label: "Dinheiro" },
  { value: "transferencia", label: "Transferência TED/DOC" },
  { value: "deposito", label: "Depósito" },
  { value: "cheque", label: "Cheque" },
  { value: "outros", label: "Outros" },
];

const PAYMENT_LABELS: Record<string, string> = {
  pix: "PIX",
  dinheiro: "Dinheiro",
  transferencia: "Transferência TED/DOC",
  ted: "TED",
  doc: "DOC",
  deposito: "Depósito",
  cheque: "Cheque",
  boleto: "Boleto",
  cartao: "Cartão",
  outros: "Outros",
};

export const paymentLabel = (value?: string | null) => {
  const key = (value || "").trim().toLowerCase();
  if (!key) return "—";
  return PAYMENT_LABELS[key] || value || "—";
};

/** Chave de agrupamento do cliente usada pelas RPCs de adiantamento. */
export const buildCustomerKey = (doc: string | null | undefined, nome: string) => {
  const digits = onlyDigits(doc);
  if (digits) return `doc:${digits}`;
  return `nome:${(nome || "").trim().toLowerCase()}`;
};

/** Converte texto digitado em campo monetário ("1.234,56" ou "1234.56") em número. */
export const parseMoneyInput = (raw: string) => {
  const text = (raw || "").trim();
  if (!text) return 0;
  const cleaned = text.replace(/[^\d.,-]/g, "");
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized = cleaned;
  if (lastComma > lastDot) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else {
    normalized = cleaned.replace(/,/g, "");
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : 0;
};

/** Total já compensado de um adiantamento (somente utilizações ativas). */
export const consumedOfAdvance = (advanceId: string, usages: CustomerAdvanceUsage[]) =>
  usages
    .filter((u) => u.advance_id === advanceId && u.status === "ativo")
    .reduce((sum, u) => sum + (Number(u.valor) || 0), 0);

export const balanceOfAdvance = (advance: CustomerAdvance, usages: CustomerAdvanceUsage[]) => {
  if (advance.status === "cancelado") return 0;
  const consumed = consumedOfAdvance(advance.id, usages);
  return Math.max(0, Math.round(((Number(advance.valor) || 0) - consumed) * 100) / 100);
};

export const situationOfAdvance = (
  advance: CustomerAdvance,
  usages: CustomerAdvanceUsage[],
): AdvanceSituation => {
  if (advance.status === "cancelado") return "cancelado";
  return balanceOfAdvance(advance, usages) > 0.004 ? "com_saldo" : "compensado";
};

export interface AdvancesSummary {
  totalRecebido: number;
  totalCompensado: number;
  saldoDisponivel: number;
  clientesComCredito: number;
}

export const summarizeAdvances = (
  advances: CustomerAdvance[],
  usages: CustomerAdvanceUsage[],
): AdvancesSummary => {
  const ativos = advances.filter((a) => a.status !== "cancelado");
  const ativosIds = new Set(ativos.map((a) => a.id));
  const totalRecebido = ativos.reduce((sum, a) => sum + (Number(a.valor) || 0), 0);
  const totalCompensado = usages
    .filter((u) => u.status === "ativo" && ativosIds.has(u.advance_id))
    .reduce((sum, u) => sum + (Number(u.valor) || 0), 0);
  const saldoDisponivel = Math.max(0, Math.round((totalRecebido - totalCompensado) * 100) / 100);

  const saldoPorCliente = new Map<string, number>();
  ativos.forEach((a) => {
    const saldo = balanceOfAdvance(a, usages);
    if (saldo > 0.004) {
      saldoPorCliente.set(a.customer_key, (saldoPorCliente.get(a.customer_key) || 0) + saldo);
    }
  });

  return {
    totalRecebido,
    totalCompensado,
    saldoDisponivel,
    clientesComCredito: saldoPorCliente.size,
  };
};

export interface CompanyAdvancesSummary extends AdvancesSummary {
  companyId: string;
  totalAdiantamentos: number;
  comSaldo: number;
  compensados: number;
  cancelados: number;
  totalCompensacoes: number;
  ultimoRecebimento: string | null;
}

/** Resumo dos adiantamentos agrupado por empresa (para os cartões da visão por empresa). */
export const summarizeAdvancesByCompany = (
  advances: CustomerAdvance[],
  usages: CustomerAdvanceUsage[],
): Map<string, CompanyAdvancesSummary> => {
  const map = new Map<string, CompanyAdvancesSummary>();
  const advancesByCompany = new Map<string, CustomerAdvance[]>();
  advances.forEach((a) => {
    const list = advancesByCompany.get(a.company_id) || [];
    list.push(a);
    advancesByCompany.set(a.company_id, list);
  });

  advancesByCompany.forEach((list, companyId) => {
    const ids = new Set(list.map((a) => a.id));
    const companyUsages = usages.filter((u) => ids.has(u.advance_id));
    const base = summarizeAdvances(list, companyUsages);
    let comSaldo = 0;
    let compensados = 0;
    let cancelados = 0;
    let ultimo: string | null = null;
    list.forEach((a) => {
      const sit = situationOfAdvance(a, companyUsages);
      if (sit === "com_saldo") comSaldo += 1;
      else if (sit === "compensado") compensados += 1;
      else cancelados += 1;
      const d = String(a.data_recebimento || "").slice(0, 10);
      if (d && (!ultimo || d > ultimo)) ultimo = d;
    });
    map.set(companyId, {
      ...base,
      companyId,
      totalAdiantamentos: list.length,
      comSaldo,
      compensados,
      cancelados,
      totalCompensacoes: companyUsages.filter((u) => u.status === "ativo").length,
      ultimoRecebimento: ultimo,
    });
  });

  return map;
};

export const matchesAdvanceSearch = (advance: CustomerAdvance, term: string) => {
  const q = term.trim().toLowerCase();
  if (!q) return true;
  const digits = onlyDigits(q);
  const nome = (advance.cliente_nome || "").toLowerCase();
  const doc = (advance.cliente_doc || "").toLowerCase();
  if (nome.includes(q)) return true;
  if (doc.includes(q)) return true;
  if (digits.length >= 3 && onlyDigits(advance.cliente_doc).includes(digits)) return true;
  return false;
};
