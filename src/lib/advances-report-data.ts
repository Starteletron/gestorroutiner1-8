/** Monta os dados dos relatórios oficiais de Adiantamentos por cliente (PDF e Excel). */
import {
  balanceOfAdvance,
  formatBRL,
  formatDateBr,
  paymentLabel,
  situationOfAdvance,
  type CustomerAdvance,
  type CustomerAdvanceUsage,
} from "@/lib/customer-advances";
import { round2 } from "@/lib/finance-reports-shared";

export interface AdvancesReportFilters {
  /** Data inicial (AAAA-MM-DD) sobre a data de recebimento do adiantamento. */
  from?: string;
  to?: string;
  /** customer_key do cliente; vazio = todos os clientes. */
  customerKey?: string | null;
  /** Situação do adiantamento (calculada com as utilizações). */
  situation?: "todos" | "com_saldo" | "compensado";
  /** Inclui adiantamentos cancelados e utilizações estornadas. */
  includeReversed?: boolean;
}

export interface AdvanceReportRow {
  advance: CustomerAdvance;
  usado: number;
  saldo: number;
  situacao: "com_saldo" | "compensado" | "cancelado";
}

export interface AdvanceUsageOrigin {
  advanceId: string;
  dataRecebimento: string;
  valor: number;
  label: string;
}

export interface AdvanceUsageNoteRow {
  operationId: string;
  nota: string;
  emissao: string;
  valorNota: number;
  dataUso: string;
  origens: AdvanceUsageOrigin[];
  origemTexto: string;
  valorUsado: number;
  status: "ativo" | "estornado";
}

export interface AdvanceCustomerBlock {
  customerKey: string;
  clienteNome: string;
  clienteDoc: string | null;
  recebido: number;
  usado: number;
  saldo: number;
  advances: AdvanceReportRow[];
  usos: AdvanceUsageNoteRow[];
}

export interface AdvancesReportData {
  filters: AdvancesReportFilters;
  filtersLabel: string;
  customers: AdvanceCustomerBlock[];
  totals: { clientes: number; recebido: number; usado: number; saldo: number };
  generatedAt: string;
}

const inRange = (date: string | null | undefined, from?: string, to?: string) => {
  const d = String(date || "").slice(0, 10);
  if (from && (!d || d < from)) return false;
  if (to && (!d || d > to)) return false;
  return true;
};

/** Agrupa as utilizações por nota compensada (operation_id), concatenando as origens quando há mais de um adiantamento. */
export const buildUsageNoteRows = (
  usages: CustomerAdvanceUsage[],
  advanceById: Map<string, CustomerAdvance>,
): AdvanceUsageNoteRow[] => {
  const byOp = new Map<string, CustomerAdvanceUsage[]>();
  usages.forEach((u) => {
    const key = u.operation_id || u.id;
    const list = byOp.get(key) || [];
    list.push(u);
    byOp.set(key, list);
  });

  const rows: AdvanceUsageNoteRow[] = [];
  byOp.forEach((list, operationId) => {
    const first = list[0];
    if (!first) return;
    const origens: AdvanceUsageOrigin[] = list
      .map((u) => {
        const adv = advanceById.get(u.advance_id);
        return {
          advanceId: u.advance_id,
          dataRecebimento: adv?.data_recebimento || u.data,
          valor: round2(u.valor),
          label: `${formatDateBr(adv?.data_recebimento || u.data)}: ${formatBRL(u.valor)}`,
        };
      })
      .sort((a, b) => String(a.dataRecebimento).localeCompare(String(b.dataRecebimento)));
    const valorUsado = round2(list.reduce((s, u) => s + (Number(u.valor) || 0), 0));
    const datas = list.map((u) => String(u.data || "").slice(0, 10)).sort();
    rows.push({
      operationId,
      nota: (first.referencia || "").trim() || (first.descricao || "").trim() || "Compensação",
      emissao: datas[0] || "",
      valorNota: valorUsado,
      dataUso: datas[datas.length - 1] || "",
      origens,
      origemTexto: origens.map((o) => o.label).join(" · "),
      valorUsado,
      status: list.some((u) => u.status === "ativo") ? "ativo" : "estornado",
    });
  });

  return rows.sort((a, b) => String(a.dataUso).localeCompare(String(b.dataUso)) || a.nota.localeCompare(b.nota));
};

export const buildAdvancesReportData = (
  advances: CustomerAdvance[],
  usages: CustomerAdvanceUsage[],
  filters: AdvancesReportFilters = {},
): AdvancesReportData => {
  const includeReversed = !!filters.includeReversed;
  const advanceById = new Map(advances.map((a) => [a.id, a]));

  const selected = advances.filter((a) => {
    if (!includeReversed && a.status === "cancelado") return false;
    if (filters.customerKey && a.customer_key !== filters.customerKey) return false;
    if (!inRange(a.data_recebimento, filters.from, filters.to)) return false;
    const sit = situationOfAdvance(a, usages);
    if (filters.situation && filters.situation !== "todos" && sit !== filters.situation) return false;
    return true;
  });

  const selectedIds = new Set(selected.map((a) => a.id));
  const relevantUsages = usages.filter((u) => {
    if (!selectedIds.has(u.advance_id)) return false;
    if (!includeReversed && u.status !== "ativo") return false;
    return true;
  });

  const byCustomer = new Map<string, CustomerAdvance[]>();
  selected.forEach((a) => {
    const key = a.customer_key || a.id;
    const list = byCustomer.get(key) || [];
    list.push(a);
    byCustomer.set(key, list);
  });

  const customers: AdvanceCustomerBlock[] = [];
  byCustomer.forEach((list, key) => {
    const ids = new Set(list.map((a) => a.id));
    const customerUsages = relevantUsages.filter((u) => ids.has(u.advance_id));
    const rows: AdvanceReportRow[] = list
      .map((a) => {
        const usado = round2(
          customerUsages
            .filter((u) => u.advance_id === a.id && (includeReversed || u.status === "ativo"))
            .reduce((s, u) => s + (Number(u.valor) || 0), 0),
        );
        return { advance: a, usado, saldo: balanceOfAdvance(a, usages), situacao: situationOfAdvance(a, usages) };
      })
      .sort((a, b) => String(a.advance.data_recebimento).localeCompare(String(b.advance.data_recebimento)));

    const recebido = round2(
      list.filter((a) => includeReversed || a.status !== "cancelado").reduce((s, a) => s + (Number(a.valor) || 0), 0),
    );
    const usado = round2(
      customerUsages.filter((u) => includeReversed || u.status === "ativo").reduce((s, u) => s + (Number(u.valor) || 0), 0),
    );
    const saldo = round2(Math.max(0, recebido - usado));
    const first = list[0];
    customers.push({
      customerKey: key,
      clienteNome: first?.cliente_nome || "Cliente sem nome",
      clienteDoc: first?.cliente_doc || null,
      recebido,
      usado,
      saldo,
      advances: rows,
      usos: buildUsageNoteRows(customerUsages, advanceById),
    });
  });

  customers.sort((a, b) => b.saldo - a.saldo || a.clienteNome.localeCompare(b.clienteNome));

  const totals = {
    clientes: customers.length,
    recebido: round2(customers.reduce((s, c) => s + c.recebido, 0)),
    usado: round2(customers.reduce((s, c) => s + c.usado, 0)),
    saldo: round2(customers.reduce((s, c) => s + c.saldo, 0)),
  };

  const parts: string[] = [];
  parts.push(filters.customerKey ? `Cliente: ${customers[0]?.clienteNome || "selecionado"}` : "Todos os clientes");
  if (filters.from || filters.to) {
    parts.push(`Período: ${filters.from ? formatDateBr(filters.from) : "início"} a ${filters.to ? formatDateBr(filters.to) : "hoje"}`);
  }
  if (filters.situation && filters.situation !== "todos") {
    parts.push(filters.situation === "com_saldo" ? "Somente com saldo" : "Totalmente compensados");
  }
  parts.push(includeReversed ? "Com estornos e cancelamentos" : "Sem estornos");

  return {
    filters,
    filtersLabel: parts.join(" · "),
    customers,
    totals,
    generatedAt: new Date().toISOString(),
  };
};

/** Rótulo da forma de recebimento do adiantamento. */
export const advancePaymentLabel = (value?: string | null) => paymentLabel(value);
