/** Monta os dados dos relatórios oficiais de Contas a Receber (PDF e Excel). */
import {
  AGING_BUCKETS,
  agingBucketOf,
  round2,
  type AgingBucket,
} from "@/lib/finance-reports-shared";
import {
  isOverdue,
  plainText,
  receivableStatus,
  type ReceivableRow,
  type ReceivableSituation,
  type ReceivableStatus,
} from "@/lib/receivables";
import { isAdvanceReceipt, receiptPaymentLabel, type AdvanceReceipt } from "@/lib/advance-receipts";
import { resolvePaymentLabel } from "@/lib/payment-methods";
import type { ReceivedReceipt } from "@/hooks/useManualReceivables";
import type { CustomerAdvance, CustomerAdvanceUsage } from "@/lib/customer-advances";
import { formatDateBr, paymentLabel } from "@/lib/customer-advances";

export interface ReportNote extends ReceivableRow {
  kind?: string;
  label: string;
  unitId?: string | null;
  sale?: any;
  title?: any;
}

export interface ReceivablesReportFilters {
  situacao: ReceivableSituation;
  de: string;
  ate: string;
  contrato: string;
  busca: string;
  unitLabel: string;
}

export interface ReportTitleRow {
  id: string;
  cliente: string;
  doc: string | null;
  descricao: string;
  referencia: string;
  vencimento: string | null;
  status: ReceivableStatus;
  statusLabel: string;
  forma: string;
  valor: number;
  recebido: number;
  emAberto: number;
  unitId: string | null;
  unitName: string;
}

export interface ReportReceiptRow {
  id: string;
  data: string;
  cliente: string;
  doc: string | null;
  titulo: string;
  forma: string;
  pagoPor: string;
  valor: number;
  advance: boolean;
}

export interface ReportClientRow {
  cliente: string;
  doc: string | null;
  titulos: number;
  proximoVencimento: string | null;
  vencido: number;
  valorTotal: number;
  recebido: number;
  emAberto: number;
}

export interface ReportAdvanceRow {
  cliente: string;
  doc: string | null;
  data: string;
  forma: string;
  observacao: string;
  situacao: string;
  valor: number;
  utilizado: number;
  saldo: number;
}

export interface ReportAdvanceUsageRow {
  cliente: string;
  dataUso: string;
  titulo: string;
  descricao: string;
  adiantamentoDe: string;
  situacao: string;
  valor: number;
}

export interface ReceivablesReportData {
  filters: ReceivablesReportFilters;
  filtersLabel: string;
  titles: ReportTitleRow[];
  receipts: ReportReceiptRow[];
  clients: ReportClientRow[];
  aging: { faixa: AgingBucket; titulos: number; saldo: number }[];
  byPayment: { forma: string; qtd: number; valor: number }[];
  advances: ReportAdvanceRow[];
  advanceUsages: ReportAdvanceUsageRow[];
  totals: {
    titulos: number;
    clientes: number;
    valorTotal: number;
    recebido: number;
    emAberto: number;
    vencido: number;
    aVencer: number;
  };
}

export const STATUS_LABEL: Record<ReceivableStatus, string> = {
  recebido: "Recebida",
  vencido: "Atrasada",
  parcial: "Parcial",
  aberto: "Pendente",
  cancelado: "Cancelada",
};

export const SITUATION_LABEL: Record<ReceivableSituation, string> = {
  abertos: "Em aberto",
  vencidos: "Vencidas",
  a_vencer: "A vencer",
  parciais: "Parciais",
  recebidos: "Recebidos",
};

const docOf = (n: ReportNote): string | null =>
  n.sale?.customer_document || n.title?.customer_document || null;

const formaOf = (n: ReportNote): string => {
  const raw = n.sale?.forma_pagamento || n.sale?.payment_method || n.title?.forma_pagamento || "";
  return raw ? resolvePaymentLabel(raw) : "—";
};

const refOf = (n: ReportNote): string => {
  if (n.kind === "nf") return n.label;
  if (n.kind === "sale") {
    const s = n.sale || {};
    if (s.sale_number) return `Venda #${s.sale_number}`;
    if (s.order_numero) return `OS ${s.order_numero}`;
    return "—";
  }
  return n.title?.numero_nota ? `NF ${n.title.numero_nota}` : "—";
};

const inScope = (n: ReportNote, f: ReceivablesReportFilters) => {
  const ref = n.due || n.date || "";
  if (f.de && (!ref || ref < f.de)) return false;
  if (f.ate && (!ref || ref > f.ate)) return false;
  if (f.contrato && n.contractId !== f.contrato) return false;
  const q = plainText(f.busca);
  if (q && !plainText(`${n.cliente} ${n.searchText}`).includes(q)) return false;
  return true;
};

const matchesSituation = (n: ReportNote, situacao: ReceivableSituation, today: string) => {
  if (situacao === "recebidos") return n.pago > 0;
  if (n.saldo <= 0) return false;
  if (situacao === "vencidos") return isOverdue(n, today);
  if (situacao === "a_vencer") return !isOverdue(n, today);
  if (situacao === "parciais") return n.pago > 0;
  return true;
};

export const buildReceivablesReportData = (params: {
  notes: ReportNote[];
  receipts: (ReceivedReceipt | AdvanceReceipt)[];
  advances: CustomerAdvance[];
  usages: CustomerAdvanceUsage[];
  filters: ReceivablesReportFilters;
  today: string;
  unitNameById?: Map<string, string>;
}): ReceivablesReportData => {
  const { notes, receipts, advances, usages, filters, today, unitNameById } = params;

  const titles: ReportTitleRow[] = notes
    .filter((n) => inScope(n, filters) && matchesSituation(n, filters.situacao, today))
    .map((n) => {
      const status = receivableStatus(n, today);
      return {
        id: n.id,
        cliente: n.cliente || "Sem cliente identificado",
        doc: docOf(n),
        descricao: n.label || n.searchText || "Título",
        referencia: refOf(n),
        vencimento: n.due,
        status,
        statusLabel: STATUS_LABEL[status],
        forma: formaOf(n),
        valor: round2(n.total),
        recebido: round2(n.pago),
        emAberto: round2(Math.max(0, n.saldo)),
        unitId: n.unitId || null,
        unitName: (n.unitId && unitNameById?.get(n.unitId)) || "",
      };
    })
    .sort((a, b) => String(a.vencimento || "").localeCompare(String(b.vencimento || "")) || a.cliente.localeCompare(b.cliente));

  const receiptRows: ReportReceiptRow[] = receipts.map((r) => {
    if (isAdvanceReceipt(r)) {
      return {
        id: r.id,
        data: r.data,
        cliente: r.cliente,
        doc: r.cliente_doc,
        titulo: r.descricao,
        forma: receiptPaymentLabel(r.forma),
        pagoPor: r.userName || "—",
        valor: round2(r.valor),
        advance: true,
      };
    }
    return {
      id: r.id,
      data: r.data,
      cliente: r.cliente,
      doc: null,
      titulo: r.descricao,
      forma: r.forma ? resolvePaymentLabel(r.forma) : "—",
      pagoPor: "—",
      valor: round2(r.valor),
      advance: false,
    };
  }).sort((a, b) => String(b.data).localeCompare(String(a.data)));

  // ---- Por cliente
  const clientMap = new Map<string, ReportClientRow>();
  titles.forEach((t) => {
    const key = `${plainText(t.cliente)}|${t.doc || ""}`;
    const cur = clientMap.get(key) || {
      cliente: t.cliente, doc: t.doc, titulos: 0, proximoVencimento: null,
      vencido: 0, valorTotal: 0, recebido: 0, emAberto: 0,
    };
    cur.titulos += 1;
    cur.valorTotal = round2(cur.valorTotal + t.valor);
    cur.recebido = round2(cur.recebido + t.recebido);
    cur.emAberto = round2(cur.emAberto + t.emAberto);
    if (t.status === "vencido") cur.vencido = round2(cur.vencido + t.emAberto);
    if (t.emAberto > 0 && t.vencimento && (!cur.proximoVencimento || t.vencimento < cur.proximoVencimento)) {
      cur.proximoVencimento = t.vencimento;
    }
    clientMap.set(key, cur);
  });
  const clients = [...clientMap.values()].sort((a, b) => b.emAberto - a.emAberto || a.cliente.localeCompare(b.cliente));

  // ---- Faixas de vencimento (em aberto)
  const agingMap = new Map<AgingBucket, { titulos: number; saldo: number }>();
  AGING_BUCKETS.forEach((b) => agingMap.set(b, { titulos: 0, saldo: 0 }));
  titles.forEach((t) => {
    if (t.emAberto <= 0) return;
    const bucket = agingBucketOf(t.vencimento, today);
    const cur = agingMap.get(bucket)!;
    cur.titulos += 1;
    cur.saldo = round2(cur.saldo + t.emAberto);
  });
  const aging = AGING_BUCKETS.map((faixa) => ({ faixa, ...agingMap.get(faixa)! }));

  // ---- Recebimentos por forma de pagamento
  const payMap = new Map<string, { forma: string; qtd: number; valor: number }>();
  receiptRows.forEach((r) => {
    const key = r.advance ? "adiantamento" : plainText(r.forma);
    const cur = payMap.get(key) || { forma: r.advance ? "Adiantamento" : r.forma, qtd: 0, valor: 0 };
    cur.qtd += 1;
    cur.valor = round2(cur.valor + r.valor);
    payMap.set(key, cur);
  });
  const byPayment = [...payMap.values()].sort((a, b) => b.valor - a.valor);

  // ---- Adiantamentos e uso dos adiantamentos
  const advById = new Map(advances.map((a) => [a.id, a]));
  const usedByAdv = new Map<string, number>();
  usages.forEach((u) => {
    if (u.status !== "ativo") return;
    usedByAdv.set(u.advance_id, round2((usedByAdv.get(u.advance_id) || 0) + (Number(u.valor) || 0)));
  });
  const advanceRows: ReportAdvanceRow[] = advances
    .map((a) => {
      const utilizado = usedByAdv.get(a.id) || 0;
      const saldo = a.status === "cancelado" ? 0 : round2(Math.max(0, (Number(a.valor) || 0) - utilizado));
      return {
        cliente: a.cliente_nome || "Sem cliente identificado",
        doc: a.cliente_doc,
        data: a.data_recebimento,
        forma: paymentLabel(a.forma_pagamento),
        observacao: a.observacao || "",
        situacao: a.status === "cancelado" ? "Cancelado" : saldo > 0 ? "Ativo com saldo" : "Quitado / Compensado",
        valor: round2(a.valor),
        utilizado,
        saldo,
      };
    })
    .sort((a, b) => String(b.data).localeCompare(String(a.data)));

  const advanceUsageRows: ReportAdvanceUsageRow[] = usages
    .map((u) => {
      const adv = advById.get(u.advance_id);
      return {
        cliente: adv?.cliente_nome || "Sem cliente identificado",
        dataUso: u.data,
        titulo: u.referencia || "—",
        descricao: u.descricao || "",
        adiantamentoDe: adv ? `${formatDateBr(adv.data_recebimento)} · ${paymentLabel(adv.forma_pagamento)}` : "—",
        situacao: u.status === "ativo" ? "Compensado" : "Estornado",
        valor: round2(u.valor),
      };
    })
    .sort((a, b) => String(b.dataUso).localeCompare(String(a.dataUso)));

  const totals = {
    titulos: titles.length,
    clientes: clients.length,
    valorTotal: round2(titles.reduce((s, t) => s + t.valor, 0)),
    recebido: round2(titles.reduce((s, t) => s + t.recebido, 0)),
    emAberto: round2(titles.reduce((s, t) => s + t.emAberto, 0)),
    vencido: round2(titles.filter((t) => t.status === "vencido").reduce((s, t) => s + t.emAberto, 0)),
    aVencer: 0,
  };
  totals.aVencer = round2(totals.emAberto - totals.vencido);

  const parts = [`Aba: ${SITUATION_LABEL[filters.situacao]}`];
  if (filters.de || filters.ate) {
    parts.push(`Período: ${filters.de ? formatDateBr(filters.de) : "início"} a ${filters.ate ? formatDateBr(filters.ate) : "hoje"}`);
  }
  if (filters.busca) parts.push(`Busca: ${filters.busca}`);
  if (filters.unitLabel) parts.push(`Unidade: ${filters.unitLabel}`);

  return {
    filters,
    filtersLabel: parts.join(" · "),
    titles,
    receipts: receiptRows,
    clients,
    aging,
    byPayment,
    advances: advanceRows,
    advanceUsages: advanceUsageRows,
    totals,
  };
};
