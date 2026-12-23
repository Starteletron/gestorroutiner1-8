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
  created_by?: string | null;
  created_at: string;
}

export type AdvanceSituation = "com_saldo" | "compensado" | "cancelado";

export type AdvanceSituationFilter = "todos" | AdvanceSituation;

export const ADVANCE_SITUATION_LABEL: Record<AdvanceSituation, string> = {
  com_saldo: "Ativo com saldo",
  compensado: "Quitado / Compensado",
  cancelado: "Cancelado",
};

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

export interface CustomerAdvancesGroupSummary extends AdvancesSummary {
  totalAdiantamentos: number;
  comSaldo: number;
  compensados: number;
  cancelados: number;
  totalCompensacoes: number;
  ultimoRecebimento: string | null;
}

export interface CustomerAdvancesGroup {
  /** Chave de agrupamento do cliente (doc:... ou nome:...). */
  key: string;
  customerKey: string;
  clienteNome: string;
  clienteDoc: string | null;
  companyIds: string[];
  advances: CustomerAdvance[];
  summary: CustomerAdvancesGroupSummary;
}

/**
 * Agrupa os adiantamentos por CLIENTE (customer_key), preservando cada crédito individualmente.
 * Os totais de cada grupo são calculados somente sobre os adiantamentos daquele cliente.
 */
export const groupAdvancesByCustomer = (
  advances: CustomerAdvance[],
  usages: CustomerAdvanceUsage[],
): CustomerAdvancesGroup[] => {
  const byCustomer = new Map<string, CustomerAdvance[]>();
  advances.forEach((a) => {
    const key = a.customer_key || buildCustomerKey(a.cliente_doc, a.cliente_nome);
    const list = byCustomer.get(key) || [];
    list.push(a);
    byCustomer.set(key, list);
  });

  const groups: CustomerAdvancesGroup[] = [];
  byCustomer.forEach((list, key) => {
    const ids = new Set(list.map((a) => a.id));
    const groupUsages = usages.filter((u) => ids.has(u.advance_id));
    const base = summarizeAdvances(list, groupUsages);
    let comSaldo = 0;
    let compensados = 0;
    let cancelados = 0;
    let ultimo: string | null = null;
    list.forEach((a) => {
      const sit = situationOfAdvance(a, groupUsages);
      if (sit === "com_saldo") comSaldo += 1;
      else if (sit === "compensado") compensados += 1;
      else cancelados += 1;
      const d = String(a.data_recebimento || "").slice(0, 10);
      if (d && (!ultimo || d > ultimo)) ultimo = d;
    });
    const first = list[0];
    const companyIds = [...new Set(list.map((a) => a.company_id))];
    groups.push({
      key,
      customerKey: key,
      clienteNome: first?.cliente_nome || "Cliente sem nome",
      clienteDoc: first?.cliente_doc || null,
      companyIds,
      advances: list,
      summary: {
        ...base,
        totalAdiantamentos: list.length,
        comSaldo,
        compensados,
        cancelados,
        totalCompensacoes: groupUsages.filter((u) => u.status === "ativo").length,
        ultimoRecebimento: ultimo,
      },
    });
  });

  return groups.sort((a, b) => {
    const sa = a.summary.saldoDisponivel || 0;
    const sb = b.summary.saldoDisponivel || 0;
    if (sb !== sa) return sb - sa;
    return a.clienteNome.localeCompare(b.clienteNome);
  });
};

/** Pesquisa da listagem principal: nome do cliente, CPF/CNPJ ou identificação de algum adiantamento dele. */
export const customerGroupMatchesSearch = (group: CustomerAdvancesGroup, term: string) => {
  const q = term.trim().toLowerCase();
  if (!q) return true;
  if ((group.clienteNome || "").toLowerCase().includes(q)) return true;
  if ((group.clienteDoc || "").toLowerCase().includes(q)) return true;
  const digits = onlyDigits(q);
  if (digits.length >= 3 && onlyDigits(group.clienteDoc).includes(digits)) return true;
  return group.advances.some((a) => {
    const code = advanceCode(a.id).toLowerCase();
    if (code.includes(q) || a.id.toLowerCase().startsWith(q)) return true;
    return false;
  });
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

/** Identificação curta e legível do adiantamento (rastreabilidade individual do crédito). */
export const advanceCode = (id?: string | null) => (id ? `AD-${String(id).slice(0, 8).toUpperCase()}` : "—");

/** Identificação curta da operação de compensação. */
export const operationCode = (id?: string | null) => (id ? `OP-${String(id).slice(0, 8).toUpperCase()}` : "—");

/** Data e hora no fuso de Brasília (dd/mm/aaaa hh:mm). */
export const formatDateTimeBr = (value?: string | null) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return formatDateBr(value);
  return d.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

/** Hora (hh:mm) de um timestamp, no fuso de Brasília. */
export const formatTimeBr = (value?: string | null) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
};

const SITUATION_TEXT: Record<AdvanceSituation, string> = {
  com_saldo: "ativo com saldo disponível",
  compensado: "quitado compensado",
  cancelado: "cancelado",
};

/** Texto de pesquisa de um adiantamento: identificação, cliente, doc, data, forma, valor e situação. */
export const advanceSearchHaystack = (advance: CustomerAdvance, usages: CustomerAdvanceUsage[] = []) => {
  const sit = situationOfAdvance(advance, usages);
  const valor = Number(advance.valor) || 0;
  return [
    advanceCode(advance.id),
    advance.id,
    advance.cliente_nome,
    advance.cliente_doc,
    onlyDigits(advance.cliente_doc),
    formatDateBr(advance.data_recebimento),
    String(advance.data_recebimento || "").slice(0, 10),
    paymentLabel(advance.forma_pagamento),
    advance.forma_pagamento,
    formatBRL(valor),
    valor.toFixed(2).replace(".", ","),
    String(valor),
    SITUATION_TEXT[sit],
    advance.observacao,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
};

/** Pesquisa dentro da empresa expandida (identificação, data, forma de pagamento, situação ou valor). */
export const matchesAdvanceFilter = (
  advance: CustomerAdvance,
  term: string,
  usages: CustomerAdvanceUsage[] = [],
) => {
  const q = term.trim().toLowerCase();
  if (!q) return true;
  if (advanceSearchHaystack(advance, usages).includes(q)) return true;
  const digits = onlyDigits(q);
  if (digits.length >= 3 && onlyDigits(advance.cliente_doc).includes(digits)) return true;
  return false;
};

/** Pesquisa da listagem principal: nome da empresa, CNPJ ou identificação de algum adiantamento dela. */
export const companyMatchesAdvanceSearch = (
  company: { nome_fantasia?: string | null; razao_social?: string | null; cnpj?: string | null },
  companyAdvances: CustomerAdvance[],
  term: string,
) => {
  const q = term.trim().toLowerCase();
  if (!q) return true;
  const nome = `${company.nome_fantasia || ""} ${company.razao_social || ""}`.toLowerCase();
  if (nome.includes(q)) return true;
  if ((company.cnpj || "").toLowerCase().includes(q)) return true;
  const digits = onlyDigits(q);
  if (digits.length >= 3 && onlyDigits(company.cnpj).includes(digits)) return true;
  return companyAdvances.some((a) => {
    const code = advanceCode(a.id).toLowerCase();
    if (code.includes(q) || a.id.toLowerCase().startsWith(q)) return true;
    if ((a.cliente_nome || "").toLowerCase().includes(q)) return true;
    if ((a.cliente_doc || "").toLowerCase().includes(q)) return true;
    if (digits.length >= 3 && onlyDigits(a.cliente_doc).includes(digits)) return true;
    return false;
  });
};

export type AdvanceLedgerKind = "entrada" | "compensacao" | "estorno" | "cancelamento";

export interface AdvanceLedgerEntry {
  id: string;
  kind: AdvanceLedgerKind;
  data: string;
  createdAt: string | null;
  descricao: string;
  referencia: string | null;
  /** Efeito no saldo: positivo = crédito, negativo = consumo. */
  valor: number;
  /** Saldo do adiantamento após este lançamento. */
  saldo: number;
  usageId: string | null;
}

const round2 = (v: number) => Math.round((Number(v) || 0) * 100) / 100;

/**
 * Memória financeira do adiantamento, montada a partir dos registros originais
 * (customer_advances + customer_advance_usages): entrada original, cada compensação,
 * estornos/reversões e saldo final. Não cria histórico paralelo.
 */
export const buildAdvanceLedger = (
  advance: CustomerAdvance,
  usages: CustomerAdvanceUsage[],
): AdvanceLedgerEntry[] => {
  const list = usages.filter((u) => u.advance_id === advance.id);
  type Ev = Omit<AdvanceLedgerEntry, "saldo"> & { order: number };
  const events: Ev[] = [
    {
      id: `${advance.id}-entrada`,
      kind: "entrada",
      data: String(advance.data_recebimento || "").slice(0, 10),
      createdAt: advance.created_at || null,
      descricao: `Entrada original do adiantamento${advance.forma_pagamento ? ` (${paymentLabel(advance.forma_pagamento)})` : ""}`,
      referencia: null,
      valor: round2(advance.valor),
      usageId: null,
      order: 0,
    },
  ];

  list.forEach((u) => {
    const valor = round2(u.valor);
    const label = u.referencia || u.descricao || "Compensação em título";
    events.push({
      id: `${u.id}-comp`,
      kind: "compensacao",
      data: String(u.data || "").slice(0, 10),
      createdAt: u.created_at || null,
      descricao: u.descricao || label,
      referencia: u.referencia || null,
      valor: -valor,
      usageId: u.id,
      order: 1,
    });
    if (u.status !== "ativo") {
      events.push({
        id: `${u.id}-est`,
        kind: "estorno",
        data: u.estornado_em ? String(u.estornado_em).slice(0, 10) : String(u.data || "").slice(0, 10),
        createdAt: u.estornado_em || null,
        descricao: `Estorno da compensação — ${label}`,
        referencia: u.referencia || null,
        valor,
        usageId: u.id,
        order: 2,
      });
    }
  });

  events.sort((a, b) => {
    const d = a.data.localeCompare(b.data);
    if (d !== 0) return d;
    if (a.order !== b.order) return a.order - b.order;
    return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
  });

  let running = 0;
  const entries: AdvanceLedgerEntry[] = events.map((e) => {
    running = round2(running + e.valor);
    const { order: _order, ...rest } = e;
    return { ...rest, saldo: running };
  });

  if (advance.status === "cancelado" && running > 0.004) {
    const saldoAnterior = running;
    running = 0;
    entries.push({
      id: `${advance.id}-cancelamento`,
      kind: "cancelamento",
      data: String(advance.created_at || advance.data_recebimento || "").slice(0, 10),
      createdAt: advance.created_at || null,
      descricao: "Cancelamento do adiantamento (saldo não utilizável)",
      referencia: null,
      valor: -round2(saldoAnterior),
      saldo: 0,
      usageId: null,
    });
  }

  return entries;
};
