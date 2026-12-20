/** Regras do Gerenciador de Certificados Digitais (cálculos, status, tipos e formatação). */

export type CertStatus = "valido" | "vence_breve" | "vencido" | "sem_certificado";

export const CERT_STATUS_LABEL: Record<CertStatus, string> = {
  valido: "Válido",
  vence_breve: "Vence em breve",
  vencido: "Vencido",
  sem_certificado: "Sem certificado",
};

export const CERT_TYPES: { value: string; label: string }[] = [
  { value: "A1_PJ", label: "A1 Pessoa Jurídica" },
  { value: "A1_PF", label: "A1 Pessoa Física" },
  { value: "A3_PJ", label: "A3 Pessoa Jurídica" },
  { value: "A3_PF", label: "A3 Pessoa Física" },
  { value: "A1", label: "A1 (não especificado)" },
  { value: "A3", label: "A3 (não especificado)" },
  { value: "OUTRO", label: "Outro tipo" },
];

export function certTypeLabel(tipo?: string | null): string {
  if (!tipo) return "Não informado";
  const found = CERT_TYPES.find((t) => t.value === tipo);
  if (found) return found.label;
  if (/^A1/i.test(tipo)) return "A1 Pessoa Jurídica";
  if (/^A3/i.test(tipo)) return "A3 Pessoa Jurídica";
  return tipo;
}

/** Converte "YYYY-MM-DD" ou ISO em Date local (meio-dia) para evitar erro de fuso. */
export function parseDateOnly(value?: string | null): Date | null {
  if (!value) return null;
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
}

export function todayLocal(): Date {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12, 0, 0);
}

/** Dias restantes até o vencimento (negativo = vencido há N dias). */
export function daysUntil(value?: string | null, today: Date = todayLocal()): number | null {
  const d = parseDateOnly(value);
  if (!d) return null;
  return Math.round((d.getTime() - today.getTime()) / 86400000);
}

export function statusFromDays(days: number | null): CertStatus {
  if (days === null) return "sem_certificado";
  if (days < 0) return "vencido";
  if (days <= 30) return "vence_breve";
  return "valido";
}

export function daysLabel(days: number | null): string {
  if (days === null) return "—";
  if (days === 0) return "Vence hoje";
  if (days > 0) return `Vence em ${days} dia${days === 1 ? "" : "s"}`;
  const n = Math.abs(days);
  return `Vencido há ${n} dia${n === 1 ? "" : "s"}`;
}

export function formatDateBr(value?: string | null): string {
  const d = parseDateOnly(value);
  if (!d) return "—";
  return d.toLocaleDateString("pt-BR");
}

export function formatCurrency(value?: number | null): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value));
}

export function formatCnpj(value?: string | null): string {
  const d = (value || "").replace(/\D/g, "");
  if (d.length !== 14) return value || "—";
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/** Faixas de vencimento usadas na seção de acompanhamento. */
export type DueBucket = "vencido" | "d7" | "d15" | "d30" | "d30mais" | "sem";

export function dueBucket(days: number | null): DueBucket {
  if (days === null) return "sem";
  if (days < 0) return "vencido";
  if (days <= 7) return "d7";
  if (days <= 15) return "d15";
  if (days <= 30) return "d30";
  return "d30mais";
}

export const DUE_BUCKETS: { key: DueBucket; label: string; hint: string }[] = [
  { key: "vencido", label: "Vencidos", hint: "Validade expirada" },
  { key: "d7", label: "Até 7 dias", hint: "Renovação urgente" },
  { key: "d15", label: "Até 15 dias", hint: "Providenciar renovação" },
  { key: "d30", label: "Até 30 dias", hint: "Atenção" },
  { key: "d30mais", label: "Mais de 30 dias", hint: "Em dia" },
];

/** Próximos 12 meses (incluindo o atual) para o gráfico de vencimentos. */
export function next12Months(today: Date = todayLocal()): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(today.getFullYear(), today.getMonth() + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
    out.push({ key, label: label.charAt(0).toUpperCase() + label.slice(1) });
  }
  return out;
}

export function monthKeyOf(value?: string | null): string | null {
  const m = String(value || "").match(/^(\d{4})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}` : null;
}
