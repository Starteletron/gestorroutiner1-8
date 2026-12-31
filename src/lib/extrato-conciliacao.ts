/**
 * Utilitários da Conciliação Bancária (Extrato x Produção).
 * Funções puras: não acessam banco nem estado.
 */

export interface ExtratoTxLike {
  _idx: number;
  data: string; // dd/mm/yyyy
  hora?: string;
  descricao: string;
  codigo?: string;
  valor: number; // positivo = entrada, negativo = saída
}

export interface ProducaoTxLike {
  id: string;
  descricao: string;
  valor: number; // sempre positivo
  tipo: string; // receita | despesa | entrada | saida
  data_vencimento: string; // yyyy-mm-dd
  data_pagamento?: string | null;
  status?: string | null;
  origem?: string | null;
  _source?: string;
  _member_name?: string;
  financial_categories?: any;
}

export interface LinkInfo {
  txId: string;
  txDescricao: string;
  txValor: number;
}

export interface ConciliacaoSugestao {
  extratoIdx: number;
  txId: string;
  score: number;
  motivo: "perfeito" | "tolerancia" | "palavras";
}

export function normalizeConciliacaoText(value: string) {
  return (value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** dd/mm/yyyy -> yyyy-mm-dd (ou "" se inválido) */
export function extratoDateToISO(data: string): string {
  const m = (data || "").match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (!m) return "";
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/** Diferença em dias entre duas datas ISO (yyyy-mm-dd). */
export function diffDaysISO(a: string, b: string): number {
  if (!a || !b) return Number.POSITIVE_INFINITY;
  const da = new Date(`${a.slice(0, 10)}T00:00:00`).getTime();
  const db = new Date(`${b.slice(0, 10)}T00:00:00`).getTime();
  if (Number.isNaN(da) || Number.isNaN(db)) return Number.POSITIVE_INFINITY;
  return Math.abs(Math.round((da - db) / 86400000));
}

export function isProducaoTx(tx: ProducaoTxLike) {
  return tx._source === "transaction";
}

export function isProducaoExpense(tx: ProducaoTxLike) {
  return tx.tipo === "despesa" || tx.tipo === "saida";
}

/** Mesma natureza: entrada do extrato x receita da produção; saída x despesa. */
export function sameNature(extratoValor: number, tx: ProducaoTxLike) {
  const extExpense = extratoValor < 0;
  return extExpense === isProducaoExpense(tx);
}

export function sameValue(extratoValor: number, tx: ProducaoTxLike) {
  return Math.abs(Math.abs(extratoValor) - Math.abs(Number(tx.valor) || 0)) < 0.01;
}

/** Palavras significativas (>= 4 letras) da descrição do extrato. */
export function significantWords(descricao: string): string[] {
  const stop = new Set(["pix", "ted", "doc", "para", "com", "dos", "das", "pag", "pagto", "compra", "venda", "cartao", "debito", "credito", "transferencia", "recebimento", "enviado", "recebido"]);
  return normalizeConciliacaoText(descricao)
    .split(" ")
    .filter((w) => w.length >= 4 && !stop.has(w));
}

export function txSearchText(tx: ProducaoTxLike) {
  const fc = tx.financial_categories;
  const fcData = fc ? (Array.isArray(fc) ? fc[0] : fc) : null;
  return normalizeConciliacaoText(
    [tx.descricao, tx._member_name || "", fcData?.nome || "", tx.origem || ""].join(" ")
  );
}

/**
 * Pontuação de um par extrato x produção:
 * 180 = valor idêntico + mesma data (casamento perfeito)
 * 140 = valor idêntico + data com tolerância de até 3 dias
 * 120 = valor idêntico + palavras-chave coincidentes
 * 0   = não é candidato
 */
export function scorePair(ext: ExtratoTxLike, tx: ProducaoTxLike): number {
  if (!sameNature(ext.valor, tx)) return 0;
  if (!sameValue(ext.valor, tx)) return 0;
  const extISO = extratoDateToISO(ext.data);
  const txISO = (tx.data_pagamento || tx.data_vencimento || "").slice(0, 10);
  const days = diffDaysISO(extISO, txISO);
  if (days === 0) return 180;
  if (days <= 3) return 140;
  const words = significantWords(ext.descricao);
  if (words.length > 0) {
    const hay = txSearchText(tx);
    if (words.some((w) => hay.includes(w))) return 120;
  }
  return 0;
}

/**
 * Conciliação automática inteligente: cada item do extrato e cada lançamento
 * da produção são usados no máximo uma vez; vence sempre o maior score.
 */
export function computeAutoConciliacao(
  extrato: ExtratoTxLike[],
  producao: ProducaoTxLike[],
  linkedMap: Record<number, LinkInfo>,
  noLinkSet: Set<number>
): ConciliacaoSugestao[] {
  const usedTx = new Set<string>(Object.values(linkedMap).map((l) => l.txId));
  const candidates: ConciliacaoSugestao[] = [];
  for (const ext of extrato) {
    if (linkedMap[ext._idx] || noLinkSet.has(ext._idx)) continue;
    for (const tx of producao) {
      if (!isProducaoTx(tx) || usedTx.has(tx.id)) continue;
      const score = scorePair(ext, tx);
      if (score > 0) {
        candidates.push({
          extratoIdx: ext._idx,
          txId: tx.id,
          score,
          motivo: score >= 180 ? "perfeito" : score >= 140 ? "tolerancia" : "palavras",
        });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score || a.extratoIdx - b.extratoIdx);
  const picked: ConciliacaoSugestao[] = [];
  const usedExt = new Set<number>();
  for (const c of candidates) {
    if (usedExt.has(c.extratoIdx) || usedTx.has(c.txId)) continue;
    usedExt.add(c.extratoIdx);
    usedTx.add(c.txId);
    picked.push(c);
  }
  return picked;
}

/** Hash estável (SHA-256 hex) para identificar uma linha do extrato. */
export async function hashStatementLine(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function formatBRLConciliacao(v: number) {
  return Math.abs(v).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatDateTimeBR(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const date = d.toLocaleDateString("pt-BR");
  const time = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `${date} às ${time}`;
}
