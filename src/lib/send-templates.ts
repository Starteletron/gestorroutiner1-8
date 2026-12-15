import { supabase } from "@/integrations/supabase/client";

export const DEFAULT_OFFICE_CC = "gestaodecontabilidad3@gmail.com";

export type SendTemplateType = "simples" | "impostos" | "parcelamento" | "pendencias" | "dp" | "geral";

export interface SendTemplate {
  subject: string;
  message: string;
}

export const SEND_TEMPLATE_LABELS: Record<SendTemplateType, string> = {
  simples: "Simples Nacional (DAS)",
  impostos: "Outros impostos",
  parcelamento: "Parcelamentos",
  pendencias: "Pendências fiscais",
  dp: "Departamento Pessoal",
  geral: "Geral",
};

export const DEFAULT_SEND_TEMPLATES: Record<SendTemplateType, SendTemplate> = {
  simples: {
    subject: "Guia do Simples Nacional - {empresa} - Competência {competencia}",
    message:
      "Prezado cliente,\n\nSegue a guia do Simples Nacional referente à competência {competencia}, com vencimento em {vencimento}.\nPor favor, realize o pagamento até a data limite para evitar multa e juros.\n\nAtenciosamente,\n{escritorio}",
  },
  impostos: {
    subject: "Guias de impostos - {empresa} - Competência {competencia}",
    message:
      "Prezado cliente,\n\nSeguem as guias de impostos referentes à competência {competencia}.\nPor favor, atente-se aos vencimentos para evitar encargos.\n\nAtenciosamente,\n{escritorio}",
  },
  parcelamento: {
    subject: "Parcelamento - {empresa} - {documento}",
    message:
      "Prezado cliente,\n\nSegue a guia de pagamento referente a {documento}, com vencimento em {vencimento}.\n\nAtenciosamente,\n{escritorio}",
  },
  pendencias: {
    subject: "Pendências fiscais - {empresa}",
    message:
      "Prezado cliente,\n\nIdentificamos as seguintes pendências fiscais em aberto: {documento}.\nPara evitar restrições e encargos, entre em contato para regularizarmos.\n\nAtenciosamente,\n{escritorio}",
  },
  dp: {
    subject: "Folha de pagamento e encargos - {empresa} - Competência {competencia}",
    message:
      "Prezados,\n\nSeguem os documentos do Departamento Pessoal (folha, recibos e guias de encargos) da competência {competencia}.\n\nAtenciosamente,\n{escritorio}",
  },
  geral: {
    subject: "Documentos - {empresa} - Competência {competencia}",
    message: "Prezado cliente,\n\nSeguem os documentos referentes à competência {competencia}.\n\nAtenciosamente,\n{escritorio}",
  },
};

export const TEMPLATE_VARIABLES = ["{empresa}", "{competencia}", "{vencimento}", "{documento}", "{escritorio}"];

// office_settings keys
export const officeTemplateKey = (t: SendTemplateType) => `send_template:${t}`;
export const companyTemplateKey = (companyId: string, t: SendTemplateType) => `send_template:${companyId}:${t}`;
export const OFFICE_CC_KEY = "office_email_cc";
export const companyCcKey = (companyId: string) => `send_cc:${companyId}`;

export function parseTemplate(value: string | null | undefined): SendTemplate | null {
  if (!value) return null;
  try {
    const v = JSON.parse(value);
    if (typeof v?.subject === "string" && typeof v?.message === "string") return v;
  } catch {
    /* ignore */
  }
  return null;
}

export function renderTemplate(text: string, vars: Record<string, string | undefined>) {
  return text.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== "" ? String(vars[k]) : m === "{vencimento}" ? "a data indicada na guia" : ""));
}

export function splitEmails(input: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  input
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .forEach((e) => {
      if (!seen.has(e)) {
        seen.add(e);
        out.push(e);
      }
    });
  return out;
}

export const isValidEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export async function upsertOfficeSetting(tenantId: string, key: string, value: string | null) {
  const { data: existing, error } = await supabase
    .from("office_settings")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("key", key)
    .maybeSingle();
  if (error) throw error;
  if (existing) {
    const { error: e } = await supabase.from("office_settings").update({ value }).eq("id", existing.id);
    if (e) throw e;
  } else {
    const { error: e } = await supabase.from("office_settings").insert({ tenant_id: tenantId, key, value });
    if (e) throw e;
  }
}

export interface ResolvedSendConfig {
  officeName: string;
  officeCc: string[];
  companyCc: string[];
  templates: Record<SendTemplateType, SendTemplate>;
}

/** Loads office defaults + company overrides (company wins). */
export async function loadSendConfig(tenantId: string | null | undefined, companyId?: string): Promise<ResolvedSendConfig> {
  const templates = { ...DEFAULT_SEND_TEMPLATES };
  let officeName = "";
  let officeCc: string[] = [DEFAULT_OFFICE_CC];
  let companyCc: string[] = [];
  if (!tenantId) return { officeName, officeCc, companyCc, templates };

  const { data } = await supabase
    .from("office_settings")
    .select("key, value")
    .eq("tenant_id", tenantId)
    .or(`key.like.send_template:%,key.like.send_cc:%,key.eq.${OFFICE_CC_KEY},key.eq.office_name`);
  const map = new Map<string, string | null>((data || []).map((r: any) => [r.key, r.value]));

  officeName = map.get("office_name") || "";
  if (map.has(OFFICE_CC_KEY)) officeCc = splitEmails(map.get(OFFICE_CC_KEY) || "");

  (Object.keys(templates) as SendTemplateType[]).forEach((t) => {
    const office = parseTemplate(map.get(officeTemplateKey(t)));
    const company = companyId ? parseTemplate(map.get(companyTemplateKey(companyId, t))) : null;
    templates[t] = company || office || templates[t];
  });
  if (companyId) companyCc = splitEmails(map.get(companyCcKey(companyId)) || "");
  return { officeName, officeCc, companyCc, templates };
}
