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

export const NO_CONTRACT = "sem-contrato";

/** Agrupa os títulos de um cliente por contrato; os sem contrato ficam juntos, no fim. */
export const groupByContract = <T extends Pick<ReceivableRow, "contractId">>(rows: T[]): { key: string; rows: T[] }[] => {
  const map = new Map<string, T[]>();
  rows.forEach((row) => {
    const key = row.contractId || NO_CONTRACT;
    map.set(key, [...(map.get(key) || []), row]);
  });
  return [...map.entries()].map(([key, list]) => ({ key, rows: list })).sort((a, b) => Number(a.key === NO_CONTRACT) - Number(b.key === NO_CONTRACT));
};
