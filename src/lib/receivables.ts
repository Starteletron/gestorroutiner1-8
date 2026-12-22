/** Regras do Contas a Receber: situação dos títulos, filtros, totais e validação da baixa. */

export type ReceivableKind = "sale" | "manual" | "nf";
export type ReceivableSituation = "abertos" | "vencidos" | "a_vencer" | "parciais" | "recebidos";

export interface ReceivableRow {
  id: string;
  kind: ReceivableKind;
  cliente: string;
  total: number;
  pago: number;
  saldo: number;
  /** Vencimento (AAAA-MM-DD) */
  due: string | null;
  /** Data da venda ou do serviço (AAAA-MM-DD) */
  date: string | null;
  contractId: string | null;
  /** Texto usado na pesquisa (número, placa, contrato, descrição) */
  searchText: string;
}

export interface ReceivableFilters {
  situacao: ReceivableSituation;
  de: string;
  ate: string;
  contrato: string;
  busca: string;
}

const cents = (value: number) => Math.round((Number(value) || 0) * 100);
export const money = (value: number) => cents(value) / 100;

export const plainText = (value: string) =>
  String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const isDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Datas do filtro: cada uma é opcional, mas a inicial não pode passar da final. */
export const receivablePeriodError = (de: string, ate: string): string | null => {
  if ((de && !isDate(de)) || (ate && !isDate(ate))) return "Informe datas válidas.";
  if (de && ate && de > ate) return "A data inicial não pode ser depois da data final.";
  return null;
};

export const isOverdue = (row: Pick<ReceivableRow, "saldo" | "due">, today: string) =>
  cents(row.saldo) > 0 && !!row.due && row.due < today;

export const isPartial = (row: Pick<ReceivableRow, "saldo" | "pago">) => cents(row.saldo) > 0 && cents(row.pago) > 0;

/** Um título sem vencimento entra no período pela data da venda ou do serviço. */
const referenceDate = (row: ReceivableRow) => row.due || row.date || "";

/** Período, contrato e pesquisa: valem para os cartões e para a lista. */
export const filterReceivableScope = <T extends ReceivableRow>(rows: T[], filters: Omit<ReceivableFilters, "situacao">): T[] => {
  const q = plainText(filters.busca);
  return rows.filter((row) => {
    if (cents(row.saldo) <= 0) return false;
    const ref = referenceDate(row);
    if (filters.de && (!ref || ref < filters.de)) return false;
    if (filters.ate && (!ref || ref > filters.ate)) return false;
    if (filters.contrato && row.contractId !== filters.contrato) return false;
    if (q && !plainText(`${row.cliente} ${row.searchText}`).includes(q)) return false;
    return true;
  });
};

export const filterBySituation = <T extends ReceivableRow>(rows: T[], situacao: ReceivableSituation, today: string): T[] => {
  if (situacao === "vencidos") return rows.filter((row) => isOverdue(row, today));
  if (situacao === "a_vencer") return rows.filter((row) => !isOverdue(row, today));
  if (situacao === "parciais") return rows.filter(isPartial);
  return rows;
};

export const receivableTotals = (rows: ReceivableRow[], today: string) => {
  let saldo = 0;
  let vencido = 0;
  let parciais = 0;
  rows.forEach((row) => {
    saldo += cents(row.saldo);
    if (isOverdue(row, today)) vencido += cents(row.saldo);
    if (isPartial(row)) parciais += 1;
  });
  return { saldo: saldo / 100, vencido: vencido / 100, aVencer: (saldo - vencido) / 100, titulos: rows.length, parciais };
};

/** Valida a baixa: valor positivo com até duas casas, sem passar do saldo, com data e forma. */
export const receiptError = (rawValue: string, saldo: number, date: string, method: string): string | null => {
  const text = String(rawValue ?? "").trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(text) || !(Number(text) > 0)) return "Informe um valor maior que zero, com até duas casas decimais.";
  if (cents(Number(text)) > cents(saldo)) return "O valor recebido não pode ser maior que o saldo em aberto.";
  if (!isDate(date)) return "Informe a data do recebimento.";
  if (!String(method || "").trim()) return "Escolha a forma de pagamento.";
  return null;
};

/** Baixa de um título lançado à mão: quita o título ou separa a parte recebida e mantém o restante em aberto. */
export const manualReceiptPlan = (openValue: number, amount: number) => {
  const remaining = cents(openValue) - cents(amount);
  return { full: remaining <= 0, remaining: Math.max(remaining, 0) / 100 };
};

export const PARTIAL_SUFFIX = " (recebimento parcial)";

/** Chave que liga um recebimento parcial ao título que continua em aberto. */
export const partialKey = (row: { company_id: string; reference_type: string | null; descricao: string; data_vencimento: string | null }) =>
  [row.company_id, row.reference_type || "", row.descricao.endsWith(PARTIAL_SUFFIX) ? row.descricao.slice(0, -PARTIAL_SUFFIX.length) : row.descricao, row.data_vencimento || ""].join("|");

/** Linha da lista: títulos de contrato ficam juntos pelo contrato; os demais, pelo cliente. */
export const receivableGroupKey = (row: Pick<ReceivableRow, "contractId" | "cliente">) =>
  row.contractId ? `contrato:${row.contractId}` : `cliente:${row.cliente || "Sem cliente identificado"}`;

/** Situação visual de um título (não altera nenhum valor; é só leitura). */
export type ReceivableStatus = "cancelado" | "recebido" | "vencido" | "parcial" | "aberto";

export const receivableStatus = (row: ReceivableRow & { status?: string | null }, today: string): ReceivableStatus => {
  const status = String(row.status || "").toLowerCase();
  if (status === "cancelado" || status === "cancelada" || status === "canceled") return "cancelado";
  if (cents(row.saldo) <= 0) return "recebido";
  if (isOverdue(row, today)) return "vencido";
  if (cents(row.pago) > 0) return "parcial";
  return "aberto";
};

/** Quantidade de títulos por aba, calculada sobre a mesma lista já carregada (sem novas consultas). */
export const receivableSituationCounts = (rows: ReceivableRow[], today: string) => {
  let vencidos = 0;
  let parciais = 0;
  rows.forEach((row) => {
    if (isOverdue(row, today)) vencidos += 1;
    if (isPartial(row)) parciais += 1;
  });
  return { abertos: rows.length, vencidos, a_vencer: rows.length - vencidos, parciais };
};

const moneyVariants = (value: number) => {
  const fixed = (cents(value) / 100).toFixed(2);
  const br = (cents(value) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${fixed} ${br} ${br.replace(/\./g, "")}`;
};

const dateVariants = (value?: string | null) => {
  if (!value) return "";
  const iso = String(value).slice(0, 10);
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  return `${iso} ${m[3]}/${m[2]}/${m[1]} ${m[3]}/${m[2]}`;
};

/** Texto pesquisável de um título: descrição, número, cliente, datas e valores. */
export const receivableSearchHaystack = (row: ReceivableRow & { label?: string; status?: string | null }) =>
  plainText([
    row.cliente,
    row.label || "",
    row.searchText || "",
    row.id,
    dateVariants(row.due),
    dateVariants(row.date),
    moneyVariants(row.total),
    moneyVariants(row.pago),
    moneyVariants(row.saldo),
  ].join(" "));

/** Pesquisa interna (por cliente/contrato): filtra os títulos em memória, sem tocar nos dados. */
export const filterReceivableRows = <T extends ReceivableRow & { label?: string }>(rows: T[], query: string): T[] => {
  const q = plainText(query);
  if (!q) return rows;
  const terms = q.split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    const hay = receivableSearchHaystack(row);
    return terms.every((term) => hay.includes(term));
  });
};
