// Regras do aviso de movimentação de notas fiscais da empresa na competência (tela do Fiscal).

export type MovementKind = "compras" | "vendas" | "servicos_prestados" | "servicos_tomados" | "outras";

export const MOVEMENT_KINDS: { kind: MovementKind; label: string }[] = [
  { kind: "compras", label: "Compras" },
  { kind: "vendas", label: "Vendas (comércio)" },
  { kind: "servicos_prestados", label: "Serviços prestados" },
  { kind: "servicos_tomados", label: "Serviços tomados" },
  { kind: "outras", label: "Sem classificação" },
];

export interface MovementNote { key?: string | null; kind: MovementKind; value?: number | string | null }

/** Nota capturada na SEFAZ: entrada é compra, saída é venda de comércio. */
export const sefazKind = (operation?: string | null): MovementKind =>
  operation === "ENTRADA" ? "compras" : operation === "SAIDA" ? "vendas" : "outras";

/** Nota anexada pelo escritório, classificada no próprio anexo. */
export function manualKind(tipoFiscal?: string | null, tipoOperacao?: string | null): MovementKind {
  if (tipoFiscal === "comercio") return tipoOperacao === "entrada" ? "compras" : tipoOperacao === "saida" ? "vendas" : "outras";
  if (tipoFiscal === "servico") return tipoOperacao === "entrada" ? "servicos_tomados" : tipoOperacao === "saida" ? "servicos_prestados" : "outras";
  return "outras";
}

/** Nota emitida pelo sistema: NFS-e é serviço prestado; NF-e e NFC-e são vendas. */
export const issuedKind = (invoiceType?: string | null): MovementKind =>
  invoiceType === "serviceInvoice" ? "servicos_prestados" : "vendas";

/** Canceladas, rejeitadas, denegadas e inutilizadas não contam como movimentação. */
export const countsAsMovement = (status?: string | null) => !/cancel|rejei|reject|deneg|inutiliz/i.test(status ?? "");

/**
 * Mês imediatamente anterior (AAAA-MM) — a apuração fiscal de uma competência
 * sempre confere as notas do mês anterior ao que está sendo trabalhado.
 * Ex.: 2026-12 → 2026-11; 2027-01 → 2026-12.
 */
export function previousMonth(anoMes: string): string {
  if (!/^\d{4}-\d{2}$/.test(anoMes)) return anoMes;
  const [y, m] = anoMes.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

/** Rótulo legível do mês (AAAA-MM → "Novembro/2026"). */
export function monthLabel(anoMes: string): string {
  if (!/^\d{4}-\d{2}$/.test(anoMes)) return anoMes;
  const [y, m] = anoMes.split("-").map(Number);
  return `${MONTH_NAMES[m - 1] ?? m}/${y}`;
}

/** Primeiro e último instante do mês (AAAA-MM) em Brasília, para datas gravadas em UTC. */
export function monthBounds(anoMes: string) {
  const [y, m] = anoMes.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { start: `${anoMes}-01T00:00:00-03:00`, end: `${next}-01T00:00:00-03:00` };
}

export type MovementSummary = { total: number; value: number; byKind: Record<MovementKind, { count: number; value: number }> };

/** Conta as notas por tipo; a mesma chave de acesso vinda de duas fontes conta uma vez só. */
export function movementSummary(notes: MovementNote[]): MovementSummary {
  const byKind = Object.fromEntries(MOVEMENT_KINDS.map((k) => [k.kind, { count: 0, value: 0 }])) as MovementSummary["byKind"];
  const seen = new Set<string>();
  let total = 0, value = 0;
  for (const n of notes) {
    const key = (n.key ?? "").replace(/\D/g, "");
    if (key.length === 44) {
      if (seen.has(key)) continue;
      seen.add(key);
    }
    const v = Number(n.value ?? 0) || 0;
    byKind[n.kind].count++;
    byKind[n.kind].value += v;
    total++;
    value += v;
  }
  return { total, value, byKind };
}

// ---------- Histórico de notas da empresa (aba Notas Fiscais do Fiscal) ----------

export type InvoiceSource = "sefaz" | "recebida" | "emitida" | "anexada";
export interface InvoiceRow {
  id: string; source: InvoiceSource; kind: MovementKind; date: string | null; number: string | null;
  /** NF-e, NFC-e, NFS-e ou Anexo. */
  doc: string; party: string | null; key: string | null; value: number;
  /** Arquivo guardado: caminho do XML da SEFAZ ou endereço do PDF/anexo. */
  file: string | null;
  /** Situação da nota (autorizada, cancelada, etc.), quando disponível. */
  status?: string | null;
}

/** Competências (MMAAAA) entre dois meses (AAAA-MM), inclusive. */
export function competenciasBetween(from: string, to: string): string[] {
  const [a, b] = from <= to ? [from, to] : [to, from];
  const out: string[] = [];
  let [y, m] = a.split("-").map(Number);
  const [ey, em] = b.split("-").map(Number);
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${String(m).padStart(2, "0")}${y}`);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
}

/** Data (AAAA-MM-DD) a partir da competência MMAAAA, usada quando a nota capturada não tem data de emissão. */
export function competenciaYmd(c?: string | null): string | null {
  if (!c || !/^\d{6}$/.test(c)) return null;
  return `${c.slice(2)}-${c.slice(0, 2)}-01`;
}

export type InvoiceKindFilter = "" | "compras" | "vendas" | "servicos";
export const INVOICE_KIND_FILTERS: { value: InvoiceKindFilter; label: string }[] = [
  { value: "", label: "Todas" }, { value: "compras", label: "Compras" },
  { value: "vendas", label: "Vendas" }, { value: "servicos", label: "Serviços" },
];
export const kindLabel = (k: MovementKind) => MOVEMENT_KINDS.find((m) => m.kind === k)?.label ?? k;

/** Período em meses (AAAA-MM), aceitando os dois invertidos; `endExclusive` é o primeiro dia do mês seguinte. */
export function monthRange(from: string, to: string) {
  const [a, b] = from <= to ? [from, to] : [to, from];
  return { from: a, to: b, startDate: `${a}-01`, endExclusive: monthBounds(b).end.slice(0, 10), start: monthBounds(a).start, end: monthBounds(b).end };
}

/** Junta as fontes sem repetir a mesma chave de acesso (vale a primeira) e ordena da mais recente para a mais antiga. */
export function mergeInvoiceRows(rows: InvoiceRow[]): InvoiceRow[] {
  const seen = new Set<string>();
  const out = rows.filter((r) => {
    const key = (r.key ?? "").replace(/\D/g, "");
    if (key.length !== 44) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return out.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || (b.number ?? "").localeCompare(a.number ?? "", undefined, { numeric: true }));
}

const foldText = (s?: string | null) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function filterInvoiceRows(rows: InvoiceRow[], f: { kind?: InvoiceKindFilter; q?: string }) {
  const q = foldText(f.q).trim();
  const qDigits = q.replace(/\D/g, "");
  return rows.filter((r) => {
    if (f.kind === "compras" && r.kind !== "compras") return false;
    if (f.kind === "vendas" && r.kind !== "vendas") return false;
    if (f.kind === "servicos" && r.kind !== "servicos_prestados" && r.kind !== "servicos_tomados") return false;
    if (!q) return true;
    if (foldText(`${r.number ?? ""} ${r.party ?? ""} ${r.doc}`).includes(q)) return true;
    return qDigits.length >= 3 && (r.key ?? "").replace(/\D/g, "").includes(qDigits);
  });
}
