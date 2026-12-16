// Regras do painel do escritório (/app/dashboard): tudo que decide um número do painel fica aqui.

export type RegimeKey = "simples_nacional" | "lucro_presumido" | "lucro_real" | "mei" | "outros";
export const REGIME_ORDER: RegimeKey[] = ["simples_nacional", "lucro_presumido", "lucro_real", "mei", "outros"];
export const REGIME_LABEL: Record<RegimeKey, string> = {
  simples_nacional: "Simples Nacional",
  lucro_presumido: "Lucro Presumido",
  lucro_real: "Lucro Real",
  mei: "MEI",
  outros: "Outros",
};

const plain = (v?: string | null) => (v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function regimeKey(raw?: string | null): RegimeKey {
  const v = plain(raw);
  if (!v) return "outros";
  if (v === "mei" || v.includes("microempreendedor")) return "mei";
  if (v.includes("simples")) return "simples_nacional";
  if (v.includes("presumido")) return "lucro_presumido";
  if (v.includes("real")) return "lucro_real";
  return "outros";
}

export function regimeBreakdown(regimes: Array<string | null | undefined>) {
  const total = regimes.length;
  return REGIME_ORDER.map((key) => {
    const count = regimes.filter((r) => regimeKey(r) === key).length;
    return { key, label: REGIME_LABEL[key], count, pct: total > 0 ? Math.round((count / total) * 100) : 0 };
  });
}

/** Variação em % sobre o mês anterior; sem base de comparação não há variação. */
export function pctChange(current: number, previous: number): number | null {
  if (!(previous > 0)) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

const ymd = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;

/** Semana de segunda a domingo que contém o dia informado (AAAA-MM-DD). */
export function weekRange(today: string) {
  const d = new Date(`${today}T00:00:00Z`);
  const fromMonday = (d.getUTCDay() + 6) % 7;
  const start = new Date(d.getTime() - fromMonday * 86400000);
  return { start: ymd(start), end: ymd(new Date(start.getTime() + 6 * 86400000)) };
}

export function addDays(day: string, days: number) {
  return ymd(new Date(new Date(`${day}T00:00:00Z`).getTime() + days * 86400000));
}

/** Últimos n meses terminando no mês informado (AAAA-MM), do mais antigo ao mais novo. */
export function monthsBack(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

export const monthShort = (month: string) => {
  const [y, m] = month.split("-");
  return `${["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"][Number(m) - 1]}/${y.slice(2)}`;
};
export const competenceLabel = (month: string) => `${month.slice(5, 7)}/${month.slice(0, 4)}`;

/** O prazo de uma obrigação cai no dia padrão dela, dentro do mês da competência. */
export function dueDate(month: string, day?: number | null): string | null {
  if (!day || day < 1) return null;
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, "0")}`;
}

// ---------- Obrigações ----------
export interface ObligationRow { nome: string; concluido: number; total: number; vencimento: string | null }
export type ObligationSituation = "concluida" | "andamento" | "pendente";
export type ObligationTab = "todas" | "a_vencer" | "andamento" | "concluidas";

export function obligationSituation(row: ObligationRow): ObligationSituation {
  if (row.total > 0 && row.concluido >= row.total) return "concluida";
  return row.concluido > 0 ? "andamento" : "pendente";
}
export function isObligationOverdue(row: ObligationRow, today: string) {
  return obligationSituation(row) !== "concluida" && !!row.vencimento && row.vencimento < today;
}
export function filterObligations<T extends ObligationRow>(rows: T[], tab: ObligationTab, today: string): T[] {
  if (tab === "concluidas") return rows.filter((r) => obligationSituation(r) === "concluida");
  if (tab === "andamento") return rows.filter((r) => obligationSituation(r) === "andamento");
  if (tab === "a_vencer") return rows.filter((r) => obligationSituation(r) !== "concluida" && !isObligationOverdue(r, today));
  return rows;
}
/** Quantas entregas (empresa x obrigação) já passaram do prazo sem conclusão. */
export function overdueDeliveries(rows: ObligationRow[], today: string) {
  return rows.filter((r) => isObligationOverdue(r, today)).reduce((sum, r) => sum + (r.total - r.concluido), 0);
}

// ---------- Financeiro do escritório (mesma regra da Gestão Financeira) ----------
export interface FeeCompany { id: string; valor_plano: number | null; dia_vencimento_honorario: number | null; cliente_desde: string | null }
export interface FeeReceivable { company_id: string; valor_devido: number | null; valor_pago: number | null; status: string | null; proxima_cobranca: string | null }
export interface OfficeIncome { valor: number | null; status: string | null; data_vencimento: string }

export function officeMonthFinance(input: { month: string; today: string; companies: FeeCompany[]; receivables: FeeReceivable[]; incomes: OfficeIncome[] }) {
  const { month, today } = input;
  let faturamento = 0, recebido = 0, emAtraso = 0;
  const monthReceivables = input.receivables.filter((r) => (r.proxima_cobranca ?? "").slice(0, 7) === month);
  for (const c of input.companies) {
    const valor = Number(c.valor_plano) || 0;
    if (valor <= 0) continue;
    if (c.cliente_desde && month < c.cliente_desde.slice(0, 7)) continue;
    const venc = dueDate(month, Math.min(Math.max(c.dia_vencimento_honorario || 10, 1), 28))!;
    const r = monthReceivables.find((x) => x.company_id === c.id);
    const pago = !!r && (r.status === "pago" || (Number(r.valor_pago) > 0 && Number(r.valor_pago) >= Number(r.valor_devido)));
    faturamento += valor;
    if (pago) recebido += valor;
    else if (venc <= today) emAtraso += valor;
  }
  for (const e of input.incomes) {
    if ((e.data_vencimento ?? "").slice(0, 7) !== month) continue;
    const valor = Number(e.valor) || 0;
    faturamento += valor;
    if (e.status === "pago") recebido += valor;
    else if (e.data_vencimento.slice(0, 10) <= today) emAtraso += valor;
  }
  return { faturamento, recebido, aReceber: Math.max(0, faturamento - recebido), emAtraso };
}

// ---------- Equipe ----------
export interface TeamMember { id: string; name: string; avatar: string | null; sector: string }
export interface TeamItem { userId: string | null; companyId: string | null; done: boolean }

const SECTORS: Array<[string, string]> = [
  ["socio_admin", "Coordenação"], ["super_admin", "Coordenação"], ["fiscal", "Fiscal"], ["dp", "Depto. Pessoal"],
  ["contabil", "Contábil"], ["financeiro", "Financeiro"], ["processual", "Societário"], ["secretaria", "Secretaria"], ["analista", "Analista"],
];
export function sectorOf(roles: string[], departamento?: string | null) {
  const hit = SECTORS.find(([role]) => roles.includes(role)) ?? SECTORS.find(([role]) => role === departamento);
  return hit ? hit[1] : "Equipe";
}

export function teamProgress(members: TeamMember[], items: TeamItem[], responsibles: Array<{ user_id: string; company_id: string }>) {
  return members.map((m) => {
    const mine = items.filter((i) => i.userId === m.id);
    const concluidas = mine.filter((i) => i.done).length;
    const emProgresso = mine.length - concluidas;
    const empresas = new Set<string>();
    responsibles.forEach((r) => r.user_id === m.id && empresas.add(r.company_id));
    mine.forEach((i) => i.companyId && empresas.add(i.companyId));
    return { ...m, empresas: empresas.size, concluidas, emProgresso, pct: mine.length > 0 ? Math.round((concluidas / mine.length) * 100) : null };
  });
}

// ---------- Atendimentos ----------
export interface RequestRow { id: string; status: string | null; user_id: string | null; updated_at: string | null }
/** lastAuthor: quem escreveu a última mensagem de cada atendimento. Se não foi o cliente, a bola está com ele. */
export function requestBuckets(requests: RequestRow[], lastAuthor: Record<string, string | null | undefined>, month: string) {
  const out = { abertos: 0, emAtendimento: 0, aguardandoCliente: 0, concluidosMes: 0 };
  for (const r of requests) {
    if (r.status === "aberta" || r.status === "aberto") out.abertos++;
    else if (r.status === "em_andamento") {
      const author = lastAuthor[r.id];
      if (author && author !== r.user_id) out.aguardandoCliente++;
      else out.emAtendimento++;
    } else if (r.status === "concluida" && (r.updated_at ?? "").slice(0, 7) === month) out.concluidosMes++;
  }
  return out;
}
