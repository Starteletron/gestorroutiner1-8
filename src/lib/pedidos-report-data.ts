/** Montagem dos dados do relatório detalhado de Pedidos e Movimentações. */
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  getColumnConfig,
  groupContractFilterKey,
  groupContractLabel,
  groupCustomerFilterKey,
  groupCustomerLabel,
  groupItemCount,
  paymentLabel,
  type KanbanOrderGroup,
} from "@/components/cliente/pedidos/pedidos-kanban-utils";

export type PedidosReportGroupBy =
  | "contrato"
  | "mes"
  | "dia"
  | "pagamento"
  | "cliente"
  | "status"
  | "origem";

export interface PedidosReportFilters {
  /** Data inicial AAAA-MM-DD (vazio = sem limite). */
  from: string;
  /** Data final AAAA-MM-DD (vazio = sem limite). */
  to: string;
  contractKey: string;
  customerKey: string;
  paymentKey: string;
  statusKey: string;
  originKey: string;
  groupBy: PedidosReportGroupBy;
}

export interface PedidosReportRow {
  key: string;
  date: string;
  dateLabel: string;
  monthKey: string;
  monthLabel: string;
  dayKey: string;
  dayLabel: string;
  orderNumber: string;
  originKey: string;
  originLabel: string;
  customerKey: string;
  customerName: string;
  customerDoc: string;
  contractKey: string;
  contractLabel: string;
  paymentKey: string;
  paymentLabel: string;
  statusKey: string;
  statusLabel: string;
  itemsCount: number;
  total: number;
  invoiceNumber: string;
  sellerName: string;
}

export interface PedidosReportGroup {
  key: string;
  label: string;
  count: number;
  total: number;
  share: number;
  ticket: number;
}

export interface PedidosReportOption {
  key: string;
  label: string;
  count: number;
}

export interface PedidosReportData {
  rows: PedidosReportRow[];
  totals: { count: number; total: number; ticket: number; items: number };
  byContract: PedidosReportGroup[];
  byMonth: PedidosReportGroup[];
  byDay: PedidosReportGroup[];
  byPayment: PedidosReportGroup[];
  byStatus: PedidosReportGroup[];
  byOrigin: PedidosReportGroup[];
  byCustomer: PedidosReportGroup[];
  primaryTitle: string;
  primaryGroups: PedidosReportGroup[];
  filtersLabel: string;
  periodLabel: string;
}

const ORIGIN_LABELS: Record<string, string> = {
  sale: "PDV / Balcão",
  store_order: "Loja online",
  lavajato: "Lava-Jato",
  fiscal_invoice: "Nota fiscal",
};

const STATUS_LABELS: Record<string, string> = {
  pendente: "Pendentes",
  nf_emitida: "NF Emitida",
  cancelado: "Cancelados",
};

export const GROUP_BY_TITLES: Record<PedidosReportGroupBy, string> = {
  contrato: "Resumo por contrato",
  mes: "Resumo por mês",
  dia: "Resumo por dia",
  pagamento: "Resumo por forma de pagamento",
  cliente: "Resumo por cliente",
  status: "Resumo por status",
  origem: "Resumo por origem",
};

export const reportContractKey = (g: KanbanOrderGroup): string =>
  groupContractFilterKey(g) || "sem-contrato";
export const reportContractLabel = (g: KanbanOrderGroup): string =>
  g.contract_id ? groupContractLabel(g) : "Sem contrato";
export const reportCustomerKey = (g: KanbanOrderGroup): string => groupCustomerFilterKey(g);
export const reportCustomerLabel = (g: KanbanOrderGroup): string => groupCustomerLabel(g);
export const reportPaymentKey = (g: KanbanOrderGroup): string =>
  String(g.forma_pagamento || "").toLowerCase().trim() || "nao_informado";
export const reportPaymentLabel = (g: KanbanOrderGroup): string =>
  g.forma_pagamento ? paymentLabel(g.forma_pagamento) : "Não informado";
export const reportStatusKey = (g: KanbanOrderGroup): string => getColumnConfig(g.status).key;
export const reportStatusLabel = (g: KanbanOrderGroup): string =>
  STATUS_LABELS[reportStatusKey(g)] || "Pendentes";
export const reportOriginKey = (g: KanbanOrderGroup): string => g.origem;
export const reportOriginLabel = (g: KanbanOrderGroup): string =>
  ORIGIN_LABELS[g.origem] || g.origem;

const toNumber = (value: unknown): number => {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const dateBr = (isoDate: string): string => {
  if (!isoDate) return "—";
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
};

const buildOptions = (
  groups: KanbanOrderGroup[],
  keyOf: (g: KanbanOrderGroup) => string,
  labelOf: (g: KanbanOrderGroup) => string,
): PedidosReportOption[] => {
  const map = new Map<string, PedidosReportOption>();
  groups.forEach((g) => {
    const key = keyOf(g);
    const existing = map.get(key);
    if (existing) existing.count += 1;
    else map.set(key, { key, label: labelOf(g), count: 1 });
  });
  return Array.from(map.values()).sort((a, b) =>
    a.label.localeCompare(b.label, "pt-BR", { sensitivity: "base" }),
  );
};

/** Opções dos seletores do relatório (contrato, cliente, pagamento, status e origem). */
export const buildReportFilterOptions = (groups: KanbanOrderGroup[]) => {
  const base = (groups || []).filter((g) => g.origem !== "fiscal_invoice");
  return {
    contracts: buildOptions(base, reportContractKey, reportContractLabel),
    customers: buildOptions(base, reportCustomerKey, reportCustomerLabel),
    payments: buildOptions(base, reportPaymentKey, reportPaymentLabel),
    statuses: buildOptions(base, reportStatusKey, reportStatusLabel),
    origins: buildOptions(base, reportOriginKey, reportOriginLabel),
  };
};

const buildGroups = (
  rows: PedidosReportRow[],
  keyOf: (r: PedidosReportRow) => string,
  labelOf: (r: PedidosReportRow) => string,
  sort: "value" | "key-desc" = "value",
): PedidosReportGroup[] => {
  const map = new Map<string, { label: string; count: number; total: number }>();
  let totalAll = 0;
  rows.forEach((r) => {
    totalAll += r.total;
    const key = keyOf(r);
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      existing.total += r.total;
    } else {
      map.set(key, { label: labelOf(r), count: 1, total: r.total });
    }
  });
  const list = Array.from(map.entries()).map(([key, v]) => ({
    key,
    label: v.label,
    count: v.count,
    total: v.total,
    share: totalAll > 0 ? (v.total / totalAll) * 100 : 0,
    ticket: v.count > 0 ? v.total / v.count : 0,
  }));
  if (sort === "key-desc") {
    return list.sort((a, b) => b.key.localeCompare(a.key));
  }
  return list.sort((a, b) => b.total - a.total || b.count - a.count);
};

/** Monta o relatório completo (linhas detalhadas + resumos por dimensão). */
export const buildPedidosReportData = (
  groups: KanbanOrderGroup[],
  filters: PedidosReportFilters,
): PedidosReportData => {
  const fromDate = filters.from ? new Date(`${filters.from}T00:00:00`) : null;
  const toDate = filters.to ? new Date(`${filters.to}T23:59:59.999`) : null;

  const rows: PedidosReportRow[] = [];
  (groups || []).forEach((group) => {
    // Cartões de notas canceladas não são pedidos: evitam contagem em dobro.
    if (group.origem === "fiscal_invoice") return;

    const d = new Date(group.date);
    const valid = !Number.isNaN(d.getTime());
    if (fromDate && valid && d < fromDate) return;
    if (toDate && valid && d > toDate) return;

    const contractKey = reportContractKey(group);
    const customerKey = reportCustomerKey(group);
    const paymentKey = reportPaymentKey(group);
    const statusKey = reportStatusKey(group);
    const originKey = reportOriginKey(group);

    if (filters.contractKey !== "todos" && contractKey !== filters.contractKey) return;
    if (filters.customerKey !== "todos" && customerKey !== filters.customerKey) return;
    if (filters.paymentKey !== "todos" && paymentKey !== filters.paymentKey) return;
    if (filters.statusKey !== "todos" && statusKey !== filters.statusKey) return;
    if (filters.originKey !== "todos" && originKey !== filters.originKey) return;

    const customer: any = group.customer || {};
    rows.push({
      key: group.key,
      date: group.date,
      dateLabel: valid ? format(d, "dd/MM/yyyy HH:mm", { locale: ptBR }) : "—",
      monthKey: valid ? format(d, "yyyy-MM") : "",
      monthLabel: valid ? format(d, "MMMM 'de' yyyy", { locale: ptBR }) : "Sem data",
      dayKey: valid ? format(d, "yyyy-MM-dd") : "",
      dayLabel: valid ? format(d, "dd/MM/yyyy") : "Sem data",
      orderNumber: group.order_number || group.key,
      originKey,
      originLabel: reportOriginLabel(group),
      customerKey,
      customerName: reportCustomerLabel(group),
      customerDoc: String(customer.cpf_cnpj || ""),
      contractKey,
      contractLabel: reportContractLabel(group),
      paymentKey,
      paymentLabel: reportPaymentLabel(group),
      statusKey,
      statusLabel: reportStatusLabel(group),
      itemsCount: groupItemCount(group),
      total: toNumber(group.totalPrice),
      invoiceNumber: group.nota_fiscal_numero || group.spedy_invoice_number || "",
      sellerName: group.seller_name || group.vendedor?.nome || "",
    });
  });

  rows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const total = rows.reduce((sum, r) => sum + r.total, 0);
  const items = rows.reduce((sum, r) => sum + r.itemsCount, 0);
  const totals = {
    count: rows.length,
    total,
    ticket: rows.length > 0 ? total / rows.length : 0,
    items,
  };

  const byContract = buildGroups(rows, (r) => r.contractKey, (r) => r.contractLabel);
  const byMonth = buildGroups(rows, (r) => r.monthKey, (r) => r.monthLabel, "key-desc");
  const byDay = buildGroups(rows, (r) => r.dayKey, (r) => r.dayLabel, "key-desc");
  const byPayment = buildGroups(rows, (r) => r.paymentKey, (r) => r.paymentLabel);
  const byStatus = buildGroups(rows, (r) => r.statusKey, (r) => r.statusLabel);
  const byOrigin = buildGroups(rows, (r) => r.originKey, (r) => r.originLabel);
  const byCustomer = buildGroups(rows, (r) => r.customerKey, (r) => r.customerName);

  const primaryMap: Record<PedidosReportGroupBy, PedidosReportGroup[]> = {
    contrato: byContract,
    mes: byMonth,
    dia: byDay,
    pagamento: byPayment,
    cliente: byCustomer,
    status: byStatus,
    origem: byOrigin,
  };

  const periodLabel =
    filters.from || filters.to
      ? `${filters.from ? dateBr(filters.from) : "início"} a ${filters.to ? dateBr(filters.to) : "hoje"}`
      : "Todo o período";

  const labelOf = (options: PedidosReportOption[], key: string, fallback: string) =>
    key === "todos" ? fallback : options.find((o) => o.key === key)?.label || key;

  const options = buildReportFilterOptions(groups || []);
  const filtersLabel = [
    `Período: ${periodLabel}`,
    `Contrato: ${labelOf(options.contracts, filters.contractKey, "Todos")}`,
    `Cliente: ${labelOf(options.customers, filters.customerKey, "Todos")}`,
    `Forma de pagamento: ${labelOf(options.payments, filters.paymentKey, "Todas")}`,
    `Status: ${labelOf(options.statuses, filters.statusKey, "Todos")}`,
    `Origem: ${labelOf(options.origins, filters.originKey, "Todas")}`,
  ].join(" · ");

  return {
    rows,
    totals,
    byContract,
    byMonth,
    byDay,
    byPayment,
    byStatus,
    byOrigin,
    byCustomer,
    primaryTitle: GROUP_BY_TITLES[filters.groupBy],
    primaryGroups: primaryMap[filters.groupBy],
    filtersLabel,
    periodLabel,
  };
};
