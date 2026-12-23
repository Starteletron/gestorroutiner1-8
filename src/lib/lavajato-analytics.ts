import type { LavaJatoOrder } from "@/hooks/useLavaJato";
import { washKind, washKindLabel, type WashKind } from "@/lib/lavajato-vehicle-types";
import { commissionByEmployee } from "@/lib/lavajato-rules";

/* ------------------------------- Período -------------------------------- */

export type PeriodKey = "hoje" | "7d" | "mes" | "mes_anterior" | "ano" | "personalizado";

export const PERIOD_OPTIONS: { key: PeriodKey; label: string }[] = [
  { key: "hoje", label: "Hoje" },
  { key: "7d", label: "Últimos 7 dias" },
  { key: "mes", label: "Este mês" },
  { key: "mes_anterior", label: "Mês anterior" },
  { key: "ano", label: "Ano atual" },
  { key: "personalizado", label: "Personalizado" },
];

export interface PeriodRange {
  from: Date;
  to: Date;
  label: string;
}

const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const endOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
};
const parseDay = (value?: string | null) => {
  if (!value) return null;
  const d = new Date(`${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d;
};
const fmtDay = (d: Date) => d.toLocaleDateString("pt-BR");

export function resolvePeriod(key: PeriodKey, customFrom?: string | null, customTo?: string | null, now = new Date()): PeriodRange {
  const today = startOfDay(now);
  if (key === "hoje") return { from: today, to: endOfDay(now), label: `Hoje · ${fmtDay(today)}` };
  if (key === "7d") {
    const from = new Date(today);
    from.setDate(from.getDate() - 6);
    return { from, to: endOfDay(now), label: `Últimos 7 dias · ${fmtDay(from)} a ${fmtDay(now)}` };
  }
  if (key === "mes") {
    const from = new Date(today.getFullYear(), today.getMonth(), 1);
    return { from, to: endOfDay(now), label: `Este mês · ${fmtDay(from)} a ${fmtDay(now)}` };
  }
  if (key === "mes_anterior") {
    const from = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const to = endOfDay(new Date(today.getFullYear(), today.getMonth(), 0));
    return { from, to, label: `Mês anterior · ${fmtDay(from)} a ${fmtDay(to)}` };
  }
  if (key === "ano") {
    const from = new Date(today.getFullYear(), 0, 1);
    return { from, to: endOfDay(now), label: `Ano atual · ${fmtDay(from)} a ${fmtDay(now)}` };
  }
  const from = parseDay(customFrom) ?? startOfDay(new Date(today.getFullYear(), today.getMonth(), 1));
  const to = endOfDay(parseDay(customTo) ?? now);
  return { from, to, label: `Personalizado · ${fmtDay(from)} a ${fmtDay(to)}` };
}

/* ------------------------------ Utilitários ------------------------------ */

const DAY_MS = 86_400_000;

export const normalizeText = (value?: string | null) =>
  (value || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ");

/** Faturamento da ordem respeitando "sem receita" e o pagamento dividido. */
export const orderRevenue = (o: LavaJatoOrder): number => {
  if (o.status === "cancelada") return 0;
  const splits = o.payment_splits;
  if (splits && splits.length > 0) {
    return splits.reduce((sum, p) => sum + (p.revenue_generating === false ? 0 : Number(p.amount) || 0), 0);
  }
  if (o.revenue_generating === false) return 0;
  return Number(o.total) || 0;
};

export const maskDocument = (doc?: string | null): string => {
  const digits = (doc || "").replace(/\D/g, "");
  if (digits.length === 11) return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
  if (digits.length === 14) return `**.***.${digits.slice(5, 8)}/${digits.slice(8, 12)}-**`;
  return doc || "—";
};

export const whatsappLink = (phone?: string | null, message?: string): string | null => {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  const full = digits.length <= 11 ? `55${digits}` : digits;
  return `https://wa.me/${full}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
};

const HOUR_FMT = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", hourCycle: "h23", timeZone: "America/Sao_Paulo" });
const WEEKDAY_FMT = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "America/Sao_Paulo" });
const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
export const WEEKDAY_LABELS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

const hourOf = (iso: string) => Number(HOUR_FMT.format(new Date(iso))) || 0;
const weekdayOf = (iso: string) => WEEKDAY_INDEX[WEEKDAY_FMT.format(new Date(iso))] ?? 0;

const washMinutes = (o: LavaJatoOrder): number | null => {
  if (!o.inicio_at || !o.fim_at) return null;
  const ms = new Date(o.fim_at).getTime() - new Date(o.inicio_at).getTime() - (Number(o.tempo_pausa_seg) || 0) * 1000;
  return ms > 0 ? ms / 60_000 : null;
};

/* -------------------------------- Tipos --------------------------------- */

export interface CustomerInfo {
  id: string;
  nome?: string | null;
  cpf_cnpj?: string | null;
  telefone?: string | null;
}
export interface VehicleInfo {
  id: string;
  tipo?: string | null;
}

export interface ClientRow {
  key: string;
  nome: string;
  documento: string;
  telefone: string | null;
  placas: string[];
  lavagens: number;
  total: number;
  ultimaLavagem: string;
  diasSemLavar: number;
}

export interface WasherRow {
  id: string;
  nome: string;
  lavagens: number;
  faturamento: number;
  comissao: number;
  tempoMedioMin: number | null;
}

export interface KindRow {
  kind: WashKind;
  label: string;
  count: number;
  pct: number;
  ticketMedio: number;
}

export interface ServiceRow {
  nome: string;
  count: number;
  total: number;
}

export interface HourRow {
  hora: number;
  label: string;
  count: number;
}

export interface WeekdayRow {
  dia: number;
  label: string;
  count: number;
}

export interface LavaJatoAnalytics {
  periodo: PeriodRange;
  totalLavagens: number;
  faturamento: number;
  ticketMedio: number;
  kpis: {
    clientes: number;
    recorrentes: number;
    taxaRecorrencia: number;
    frequenciaMediaDias: number | null;
    ticketMedioCliente: number;
  };
  topClientes: ClientRow[];
  clientesSumidos: ClientRow[];
  lavadores: WasherRow[];
  veiculos: KindRow[];
  veiculoDestaque: KindRow | null;
  servicos: ServiceRow[];
  horarios: HourRow[];
  diasSemana: WeekdayRow[];
}

export interface AnalyticsInput {
  orders: LavaJatoOrder[];
  vehicles?: VehicleInfo[];
  customers?: CustomerInfo[];
  from: Date;
  to: Date;
  now?: Date;
  churnDays?: number;
}

/* ------------------------------ Agregações ------------------------------ */

/** Apelido nome normalizado → customer_id: evita que variações de digitação dividam o mesmo cliente. */
function buildNameAlias(orders: LavaJatoOrder[]): Map<string, string> {
  const alias = new Map<string, string>();
  for (const o of orders) {
    const name = normalizeText(o.cliente_nome);
    if (o.customer_id && name) alias.set(name, o.customer_id);
  }
  return alias;
}

const customerKey = (o: LavaJatoOrder, alias?: Map<string, string>): string | null => {
  if (o.customer_id) return `id:${o.customer_id}`;
  const name = normalizeText(o.cliente_nome);
  if (!name) return null;
  const aliased = alias?.get(name);
  return aliased ? `id:${aliased}` : `nome:${name}`;
};

interface ClientAcc {
  key: string;
  nome: string;
  customerId: string | null;
  placas: Set<string>;
  lavagens: number;
  total: number;
  ultima: number;
  datas: number[];
}

function buildClients(orders: LavaJatoOrder[], alias?: Map<string, string>): Map<string, ClientAcc> {
  const map = new Map<string, ClientAcc>();
  for (const o of orders) {
    const key = customerKey(o, alias);
    if (!key) continue;
    let acc = map.get(key);
    if (!acc) {
      acc = {
        key,
        nome: (o.cliente_nome || "").trim() || "Cliente sem nome",
        customerId: o.customer_id || null,
        placas: new Set<string>(),
        lavagens: 0,
        total: 0,
        ultima: 0,
        datas: [],
      };
      map.set(key, acc);
    } else if (!acc.customerId && o.customer_id) {
      acc.customerId = o.customer_id;
    }
    const t = new Date(o.entrada_at).getTime();
    acc.lavagens += 1;
    acc.total += orderRevenue(o);
    acc.datas.push(t);
    if (t > acc.ultima) acc.ultima = t;
    const placa = (o.placa || "").trim().toUpperCase();
    if (placa) acc.placas.add(placa);
  }
  return map;
}

function toClientRow(acc: ClientAcc, customers: Map<string, CustomerInfo>, now: Date): ClientRow {
  const info = acc.customerId ? customers.get(acc.customerId) : undefined;
  return {
    key: acc.key,
    nome: acc.nome,
    documento: maskDocument(info?.cpf_cnpj),
    telefone: info?.telefone || null,
    placas: [...acc.placas].slice(0, 3),
    lavagens: acc.lavagens,
    total: acc.total,
    ultimaLavagem: new Date(acc.ultima).toISOString(),
    diasSemLavar: Math.max(0, Math.floor((now.getTime() - acc.ultima) / DAY_MS)),
  };
}

export function computeLavaJatoAnalytics(input: AnalyticsInput): LavaJatoAnalytics {
  const now = input.now ?? new Date();
  const churnDays = input.churnDays ?? 30;
  const vehicleTipo = new Map<string, string | null>();
  (input.vehicles || []).forEach((v) => vehicleTipo.set(v.id, v.tipo ?? null));
  const customers = new Map<string, CustomerInfo>();
  (input.customers || []).forEach((c) => customers.set(c.id, c));

  const valid = input.orders.filter((o) => o.status !== "cancelada");
  const fromMs = input.from.getTime();
  const toMs = input.to.getTime();
  const inPeriod = valid.filter((o) => {
    const t = new Date(o.entrada_at).getTime();
    return t >= fromMs && t <= toMs;
  });

  const faturamento = inPeriod.reduce((s, o) => s + orderRevenue(o), 0);
  const totalLavagens = inPeriod.length;
  const ticketMedio = totalLavagens ? faturamento / totalLavagens : 0;

  /* Bloco A — CRM */
  const nameAlias = buildNameAlias(valid);
  const periodClients = buildClients(inPeriod, nameAlias);
  const allClients = buildClients(valid, nameAlias);
  const clientes = periodClients.size;
  const recorrentes = [...periodClients.values()].filter((c) => c.lavagens > 1).length;
  const taxaRecorrencia = clientes ? (recorrentes / clientes) * 100 : 0;

  let intervalSum = 0;
  let intervalCount = 0;
  periodClients.forEach((acc) => {
    if (acc.datas.length < 2) return;
    const sorted = [...acc.datas].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const cur = sorted[i];
      if (prev === undefined || cur === undefined) continue;
      intervalSum += (cur - prev) / DAY_MS;
      intervalCount += 1;
    }
  });
  const frequenciaMediaDias = intervalCount ? intervalSum / intervalCount : null;

  const topClientes = [...periodClients.values()]
    .sort((a, b) => b.lavagens - a.lavagens || b.total - a.total)
    .slice(0, 10)
    .map((acc) => toClientRow(acc, customers, now));

  const clientesSumidos = [...allClients.values()]
    .map((acc) => toClientRow(acc, customers, now))
    .filter((row) => row.lavagens >= 2 && row.diasSemLavar > churnDays)
    .sort((a, b) => b.diasSemLavar - a.diasSemLavar)
    .slice(0, 20);

  /* Bloco B — Lavadores */
  const commission = new Map(commissionByEmployee(inPeriod).map((r) => [r.employeeId, r.total] as [string, number]));
  const washerMap = new Map<string, { id: string; nome: string; lavagens: number; faturamento: number; tempoSum: number; tempoCount: number }>();
  for (const o of inPeriod) {
    // Fallback: quando a ordem não tem lavador definido, usa o executor da etapa de serviço.
    const stageExec = (o.lavajato_order_items || []).find(
      (i: any) => i?.tipo === "servico" && i?.executor_employee_id,
    );
    const id =
      o.washer_employee_id ||
      (normalizeText(o.washer_name) ? `nome:${normalizeText(o.washer_name)}` : null) ||
      stageExec?.executor_employee_id ||
      null;
    if (!id) continue;
    let row = washerMap.get(id);
    if (!row) {
      const nome = (o.washer_name || "").trim() || (stageExec?.executor_name || "").trim() || "Lavador";
      row = { id, nome, lavagens: 0, faturamento: 0, tempoSum: 0, tempoCount: 0 };
      washerMap.set(id, row);
    }
    row.lavagens += 1;
    row.faturamento += orderRevenue(o);
    const mins = washMinutes(o);
    if (mins !== null) {
      row.tempoSum += mins;
      row.tempoCount += 1;
    }
  }
  const lavadores: WasherRow[] = [...washerMap.values()].map((r) => ({
    id: r.id,
    nome: r.nome,
    lavagens: r.lavagens,
    faturamento: r.faturamento,
    comissao: commission.get(r.id) ?? 0,
    tempoMedioMin: r.tempoCount ? r.tempoSum / r.tempoCount : null,
  }));
  commission.forEach((total, employeeId) => {
    if (washerMap.has(employeeId) || total <= 0) return;
    lavadores.push({ id: employeeId, nome: "Equipe (adicionais)", lavagens: 0, faturamento: 0, comissao: total, tempoMedioMin: null });
  });
  lavadores.sort((a, b) => b.lavagens - a.lavagens || b.faturamento - a.faturamento || b.comissao - a.comissao);

  /* Bloco C — Veículos e serviços */
  const kindMap = new Map<WashKind, { count: number; revenue: number }>();
  const serviceMap = new Map<string, { count: number; total: number }>();
  for (const o of inPeriod) {
    const kind = washKind(o, o.vehicle_id ? vehicleTipo.get(o.vehicle_id) ?? null : null);
    const acc = kindMap.get(kind) || { count: 0, revenue: 0 };
    acc.count += 1;
    acc.revenue += orderRevenue(o);
    kindMap.set(kind, acc);
    for (const item of o.lavajato_order_items || []) {
      const nome = String(item?.nome || "").trim();
      if (!nome) continue;
      const s = serviceMap.get(nome) || { count: 0, total: 0 };
      s.count += Number(item?.quantidade) || 1;
      s.total += Number(item?.total) || 0;
      serviceMap.set(nome, s);
    }
  }
  const veiculos: KindRow[] = [...kindMap.entries()]
    .map(([kind, acc]) => ({
      kind,
      label: washKindLabel(kind),
      count: acc.count,
      pct: totalLavagens ? (acc.count / totalLavagens) * 100 : 0,
      ticketMedio: acc.count ? acc.revenue / acc.count : 0,
    }))
    .sort((a, b) => b.count - a.count);
  const servicos: ServiceRow[] = [...serviceMap.entries()]
    .map(([nome, acc]) => ({ nome, count: acc.count, total: acc.total }))
    .sort((a, b) => b.count - a.count || b.total - a.total)
    .slice(0, 8);

  /* Bloco D — Ritmo operacional */
  const hourCounts = new Array<number>(24).fill(0);
  const weekdayCounts = new Array<number>(7).fill(0);
  for (const o of inPeriod) {
    const h = hourOf(o.entrada_at);
    if (h >= 0 && h < 24) hourCounts[h] = (hourCounts[h] ?? 0) + 1;
    const d = weekdayOf(o.entrada_at);
    weekdayCounts[d] = (weekdayCounts[d] ?? 0) + 1;
  }
  const horarios: HourRow[] = [];
  for (let h = 7; h <= 20; h++) horarios.push({ hora: h, label: `${String(h).padStart(2, "0")}h`, count: hourCounts[h] ?? 0 });
  const diasSemana: WeekdayRow[] = [1, 2, 3, 4, 5, 6, 0].map((dia) => ({
    dia,
    label: WEEKDAY_LABELS[dia] ?? "",
    count: weekdayCounts[dia] ?? 0,
  }));

  return {
    periodo: { from: input.from, to: input.to, label: "" },
    totalLavagens,
    faturamento,
    ticketMedio,
    kpis: {
      clientes,
      recorrentes,
      taxaRecorrencia,
      frequenciaMediaDias,
      ticketMedioCliente: clientes ? faturamento / clientes : 0,
    },
    topClientes,
    clientesSumidos,
    lavadores,
    veiculos,
    veiculoDestaque: veiculos[0] ?? null,
    servicos,
    horarios,
    diasSemana,
  };
}

/* ------------------------------ Paginação ------------------------------- */

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];

export function paginate<T>(items: T[], page: number, pageSize: number) {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  const startIndex = (current - 1) * pageSize;
  const slice = items.slice(startIndex, startIndex + pageSize);
  return {
    slice,
    page: current,
    totalPages,
    total,
    inicio: total === 0 ? 0 : startIndex + 1,
    fim: Math.min(startIndex + pageSize, total),
  };
}

export function pageList(current: number, totalPages: number): (number | "ellipsis")[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const pages: (number | "ellipsis")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
}

/* --------------------------- Abas do histórico -------------------------- */

export type HistoryTabKey = "todas" | "finalizadas" | "patio" | "a_receber" | "canceladas";

export const HISTORY_TABS: { key: HistoryTabKey; label: string }[] = [
  { key: "todas", label: "Todas" },
  { key: "finalizadas", label: "Finalizadas" },
  { key: "patio", label: "No Pátio / Em Andamento" },
  { key: "a_receber", label: "A Receber / Parciais" },
  { key: "canceladas", label: "Canceladas" },
];

const PATIO_STATUSES = ["aguardando", "em_lavagem", "pausada", "aguardando_retirada"];

export const isReceivableOrder = (o: LavaJatoOrder) => {
  if (o.status === "cancelada") return false;
  if (o.pagamento_status === "parcial") return true;
  if (o.pagamento_status === "pendente") return true;
  if (o.forma_pagamento_prevista === "fiado" && !o.pago) return true;
  return !!o.sale_id && !o.pago;
};

export function matchesHistoryTab(o: LavaJatoOrder, tab: HistoryTabKey): boolean {
  if (tab === "todas") return true;
  if (tab === "finalizadas") return o.status === "finalizada";
  if (tab === "patio") return PATIO_STATUSES.includes(o.status);
  if (tab === "a_receber") return isReceivableOrder(o);
  return o.status === "cancelada";
}
