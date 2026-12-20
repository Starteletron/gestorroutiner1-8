/** Monta a visão gerencial do Gerenciador de Certificados a partir dos dados reais do banco. */
import {
  certTypeLabel, daysUntil, dueBucket, monthKeyOf, next12Months, statusFromDays, todayLocal,
  type CertStatus, type DueBucket,
} from "@/lib/certificados";
import type { CertCompanyRow, CertEnvRow, CertResponsavelLink } from "@/hooks/useCertificados";
import type { CertRowView } from "@/components/app/certificados/CertTable";
import type { CertAlertItem } from "@/components/app/certificados/CertAlerts";
import type { CertKpis } from "@/components/app/certificados/CertKpiCards";

export interface CertView {
  rows: CertRowView[];
  kpis: CertKpis;
  dueCounts: Record<DueBucket, number>;
  alerts: CertAlertItem[];
  statusData: { name: string; value: number; color: string }[];
  monthData: { label: string; value: number }[];
  typeData: { name: string; value: number; color: string }[];
  responsaveis: { id: string; nome: string }[];
  responsavelByCompany: Map<string, string>;
}

const STATUS_COLORS: Record<CertStatus, string> = {
  valido: "#10b981",
  vence_breve: "#f59e0b",
  vencido: "#ef4444",
  sem_certificado: "#94a3b8",
};

const TYPE_COLORS = ["#2563eb", "#0ea5e9", "#8b5cf6", "#f59e0b", "#10b981", "#ef4444", "#64748b"];

export function buildCertView(
  companies: CertCompanyRow[],
  envRows: CertEnvRow[],
  links: CertResponsavelLink[],
): CertView {
  const today = todayLocal();

  // Responsável técnico principal por empresa
  const responsavelByCompany = new Map<string, string>();
  const responsaveisMap = new Map<string, string>();
  for (const l of links) {
    const r = l.responsavel;
    if (!r) continue;
    responsaveisMap.set(r.id, r.nome);
    if (!responsavelByCompany.has(l.company_id) || l.principal) {
      responsavelByCompany.set(l.company_id, r.nome);
    }
  }

  // Certificados por ambiente: usa o registro mais recente por empresa
  const envByCompany = new Map<string, CertEnvRow>();
  for (const e of envRows) {
    const cur = envByCompany.get(e.company_id);
    if (!cur || String(e.certificate_uploaded_at || "") > String(cur.certificate_uploaded_at || "")) {
      envByCompany.set(e.company_id, e);
    }
  }

  const rows: CertRowView[] = companies.map((c) => {
    const env = envByCompany.get(c.id);
    const vencimento = c.certificado_digital_vencimento || c.certificate_valid_until || env?.certificate_valid_until || null;
    const tipo = c.certificado_digital_tipo || c.certificate_type || env?.certificate_type || null;
    const dias = daysUntil(vencimento, today);
    const status = statusFromDays(dias);
    const hasFile = !!(c.certificate_storage_path || env?.certificate_storage_path || c.certificate_uploaded_at || env?.certificate_uploaded_at);
    return {
      companyId: c.id,
      name: c.razao_social || c.nome_fantasia || "Empresa sem nome",
      fantasia: c.nome_fantasia,
      cnpj: c.cnpj,
      tipo,
      valor: c.certificado_digital_valor != null ? Number(c.certificado_digital_valor) : null,
      emissao: c.certificate_uploaded_at || env?.certificate_uploaded_at || null,
      vencimento,
      dias,
      status,
      responsavel: responsavelByCompany.get(c.id) || null,
      hasFile,
    };
  });

  const validos = rows.filter((r) => r.status === "valido").length;
  const venceBreve = rows.filter((r) => r.status === "vence_breve").length;
  const vencidos = rows.filter((r) => r.status === "vencido").length;
  const semCertificado = rows.filter((r) => r.status === "sem_certificado").length;
  const investimento = rows.reduce((s, r) => s + (r.valor || 0), 0);
  const renovacaoPrevista = rows
    .filter((r) => r.status === "vencido" || r.status === "vence_breve")
    .reduce((s, r) => s + (r.valor || 0), 0);

  const kpis: CertKpis = {
    totalEmpresas: rows.length,
    validos,
    vencidos,
    venceBreve,
    semCertificado,
    investimento,
    renovacaoPrevista,
    taxaValidade: rows.length ? (validos / rows.length) * 100 : 0,
  };

  const dueCounts: Record<DueBucket, number> = { vencido: 0, d7: 0, d15: 0, d30: 0, d30mais: 0, sem: 0 };
  for (const r of rows) dueCounts[dueBucket(r.dias)]++;

  const alerts: CertAlertItem[] = [];
  for (const r of rows) {
    if (r.status === "vencido") {
      alerts.push({ id: `${r.companyId}-venc`, companyId: r.companyId, companyName: r.name, kind: "vencido", message: `Certificado vencido há ${Math.abs(r.dias || 0)} dia(s)`, days: r.dias });
    } else if (r.status === "vence_breve") {
      alerts.push({ id: `${r.companyId}-breve`, companyId: r.companyId, companyName: r.name, kind: "vence_breve", message: `Vence em ${r.dias} dia(s)`, days: r.dias });
    } else if (r.status === "sem_certificado") {
      alerts.push({ id: `${r.companyId}-sem`, companyId: r.companyId, companyName: r.name, kind: "sem_certificado", message: "Empresa sem certificado cadastrado" });
    } else if (!r.hasFile) {
      alerts.push({ id: `${r.companyId}-arq`, companyId: r.companyId, companyName: r.name, kind: "sem_arquivo", message: "Certificado sem arquivo associado" });
    } else if (!r.tipo || r.valor == null) {
      alerts.push({ id: `${r.companyId}-inc`, companyId: r.companyId, companyName: r.name, kind: "incompleto", message: "Cadastro incompleto (tipo ou valor)" });
    }
  }
  const order: Record<string, number> = { vencido: 0, vence_breve: 1, sem_certificado: 2, sem_arquivo: 3, incompleto: 4 };
  alerts.sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9));

  const statusData = [
    { name: "Válidos", value: validos, color: STATUS_COLORS.valido },
    { name: "Vencem em breve", value: venceBreve, color: STATUS_COLORS.vence_breve },
    { name: "Vencidos", value: vencidos, color: STATUS_COLORS.vencido },
    { name: "Sem certificado", value: semCertificado, color: STATUS_COLORS.sem_certificado },
  ].filter((d) => d.value > 0);

  const months = next12Months(today);
  const monthCount = new Map<string, number>();
  for (const r of rows) {
    const key = monthKeyOf(r.vencimento);
    if (key) monthCount.set(key, (monthCount.get(key) || 0) + 1);
  }
  const monthData = months.map((m) => ({ label: m.label, value: monthCount.get(m.key) || 0 }));

  const typeCount = new Map<string, number>();
  for (const r of rows) {
    if (!r.tipo) continue;
    const label = certTypeLabel(r.tipo);
    typeCount.set(label, (typeCount.get(label) || 0) + 1);
  }
  const typeData = [...typeCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, value], i) => ({ name, value, color: TYPE_COLORS[i % TYPE_COLORS.length] }));

  const responsaveis = [...responsaveisMap.entries()].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome));

  return { rows, kpis, dueCounts, alerts, statusData, monthData, typeData, responsaveis, responsavelByCompany };
}
