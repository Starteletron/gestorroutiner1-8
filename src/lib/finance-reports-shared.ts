/** Tipos e utilitários compartilhados pelos relatórios oficiais (PDF e Excel) do Financeiro. */

export interface ReportCompanyInfo {
  razao_social?: string | null;
  nome_fantasia?: string | null;
  cnpj?: string | null;
}

export interface ReportMeta {
  company: ReportCompanyInfo;
  /** Unidade exibida no cabeçalho (ex.: "Matriz — SKYLINK LTDA" ou "Todas as unidades"). */
  unitLabel?: string | null;
  /** Texto dos filtros aplicados (ex.: "Todos os clientes", "Aba: Em aberto"). */
  filtersLabel?: string | null;
  /** Data de referência (AAAA-MM-DD). */
  positionDate: string;
}

export const round2 = (v: number) => Math.round((Number(v) || 0) * 100) / 100;

export const brl = (v: number | null | undefined) =>
  (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const brlPlain = (v: number | null | undefined) =>
  (Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const dateBr = (value?: string | null) => {
  if (!value) return "—";
  const iso = String(value).slice(0, 10);
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return "—";
  return `${d}/${m}/${y}`;
};

export const docLabel = (value?: string | null) => {
  const raw = String(value || "").trim();
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 11) return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  if (digits.length === 14) return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
  return raw || "—";
};

export const companyLine = (company: ReportCompanyInfo) => {
  const name = company.razao_social || company.nome_fantasia || "Empresa";
  const cnpj = company.cnpj ? ` · ${docLabel(company.cnpj)}` : "";
  return `${name}${cnpj}`;
};

export const slugify = (value: string) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

/** Dispara o download de um Blob no navegador. */
export const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
};

/** Cores oficiais dos relatórios (azul institucional). */
export const REPORT_COLORS = {
  primary: "#1F3864",
  primaryRgb: [31, 56, 100] as [number, number, number],
  soft: "#EEF2F8",
  text: "#1F2937",
  muted: "#6B7280",
  border: "#D1D5DB",
  green: "#047857",
  red: "#B91C1C",
  amber: "#B45309",
  violet: "#6D28D9",
};

/** Faixas de vencimento (em aberto) usadas no resumo do Contas a Receber. */
export const AGING_BUCKETS = [
  "A vencer",
  "Vence hoje",
  "Vencido 1–30 dias",
  "Vencido 31–60 dias",
  "Vencido 61–90 dias",
  "Vencido há mais de 90 dias",
] as const;

export type AgingBucket = (typeof AGING_BUCKETS)[number];

const daysBetween = (fromIso: string, toIso: string) => {
  const a = Date.parse(`${fromIso}T12:00:00Z`);
  const b = Date.parse(`${toIso}T12:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86400000);
};

/** Classifica um saldo em aberto pela faixa de vencimento em relação à data de posição. */
export const agingBucketOf = (due: string | null | undefined, today: string): AgingBucket => {
  if (!due) return "A vencer";
  const d = String(due).slice(0, 10);
  if (d > today) return "A vencer";
  if (d === today) return "Vence hoje";
  const late = daysBetween(d, today);
  if (late <= 30) return "Vencido 1–30 dias";
  if (late <= 60) return "Vencido 31–60 dias";
  if (late <= 90) return "Vencido 61–90 dias";
  return "Vencido há mais de 90 dias";
};
