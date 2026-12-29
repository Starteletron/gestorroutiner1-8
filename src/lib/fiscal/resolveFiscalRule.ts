import { supabase } from "@/integrations/supabase/client";
import type { TaxType } from "./catalogs";

export interface FiscalRuleRecord {
  id: string;
  scenario_id: string;
  tax_type: string;
  ncm: string | null;
  product_id: string | null;
  uf: string | null;
  is_general_rule: boolean;
  priority: number;
  ativo: boolean;
  params: Record<string, any>;
}

export type RuleLevel =
  | "produto_uf"
  | "ncm_uf"
  | "produto"
  | "ncm"
  | "geral_uf"
  | "geral"
  | "nao_configurado";

export const RULE_LEVEL_LABELS: Record<RuleLevel, string> = {
  produto_uf: "Exceção do produto para a UF",
  ncm_uf: "NCM + UF",
  produto: "Exceção do produto",
  ncm: "NCM",
  geral_uf: "Regra geral para a UF",
  geral: "Regra geral",
  nao_configurado: "Não configurado",
};

export interface ResolveContext {
  taxType: TaxType;
  productId?: string | null;
  ncm?: string | null;
  ufDestino?: string | null;
}

export interface ResolvedRule {
  level: RuleLevel;
  priority: number;
  rule: FiscalRuleRecord | null;
  params: Record<string, any> | null;
}

function levelOf(rule: FiscalRuleRecord): RuleLevel {
  if (rule.product_id && rule.uf) return "produto_uf";
  if (rule.ncm && rule.uf) return "ncm_uf";
  if (rule.product_id) return "produto";
  if (rule.ncm) return "ncm";
  if (rule.is_general_rule && rule.uf) return "geral_uf";
  return "geral";
}

/**
 * Seleciona, entre as regras já carregadas, a que se aplica ao contexto,
 * seguindo a hierarquia:
 * Produto+UF > NCM+UF > Produto > NCM > Regra geral+UF > Regra geral.
 */
export function pickRule(rules: FiscalRuleRecord[], ctx: ResolveContext): ResolvedRule {
  const candidates = rules.filter((r) => {
    if (!r.ativo) return false;
    if (r.tax_type !== ctx.taxType) return false;
    if (r.uf && r.uf !== ctx.ufDestino) return false;
    if (r.product_id && r.product_id !== ctx.productId) return false;
    if (r.ncm && r.ncm !== ctx.ncm) return false;
    if (!r.product_id && !r.ncm && !r.is_general_rule) return false;
    return true;
  });

  if (candidates.length === 0) {
    return { level: "nao_configurado", priority: 0, rule: null, params: null };
  }

  const best = candidates.reduce((a, b) => (b.priority > a.priority ? b : a));
  return { level: levelOf(best), priority: best.priority, rule: best, params: best.params };
}

export type RuleMissReason = "no_rule" | "uf_mismatch" | "column_mismatch";

export interface RuleDiagnosis {
  reason: RuleMissReason;
  /** UF exigida pelas regras encontradas (quando o motivo é uf_mismatch). */
  configuredUf?: string;
  /** Colunas que possuem valores preenchidos na regra (quando o motivo é column_mismatch). */
  configuredColumns?: string[];
}

const hasFilledValues = (obj: any) =>
  !!obj &&
  typeof obj === "object" &&
  Object.values(obj).some((v) => v !== "" && v !== null && v !== undefined && v !== false);

/**
 * Explica por que nenhuma regra casou com o contexto: UF divergente,
 * coluna tributária não preenchida ou ausência total de regra.
 */
export function diagnoseRule(rules: FiscalRuleRecord[], ctx: ResolveContext): RuleDiagnosis {
  const sameTax = rules.filter((r) => r.ativo && r.tax_type === ctx.taxType);
  const matchesItem = (r: FiscalRuleRecord) => {
    if (r.product_id && r.product_id !== ctx.productId) return false;
    if (r.ncm && r.ncm !== ctx.ncm) return false;
    if (!r.product_id && !r.ncm && !r.is_general_rule) return false;
    return true;
  };
  const base = sameTax.filter(matchesItem);
  if (base.length === 0) return { reason: "no_rule" };

  const compatible = base.filter((r) => !r.uf || r.uf === ctx.ufDestino);
  if (compatible.length === 0) {
    const withUf = base.find((r) => r.uf);
    return withUf
      ? { reason: "uf_mismatch", configuredUf: withUf.uf || undefined }
      : { reason: "no_rule" };
  }

  const filled = new Set<string>();
  compatible.forEach((r) => {
    const cols = (r.params as any)?.columns || {};
    Object.entries(cols).forEach(([key, value]) => {
      if (hasFilledValues(value)) filled.add(key);
    });
  });
  if (filled.size > 0) {
    return { reason: "column_mismatch", configuredColumns: Array.from(filled) };
  }
  return { reason: "no_rule" };
}

/** Busca as regras do cenário no banco e resolve a aplicável. */
export async function resolveFiscalRule(
  scenarioId: string,
  ctx: ResolveContext,
): Promise<ResolvedRule> {
  const { data, error } = await supabase
    .from("fiscal_rules")
    .select("*")
    .eq("scenario_id", scenarioId)
    .eq("tax_type", ctx.taxType)
    .eq("ativo", true);

  if (error) throw error;
  return pickRule((data || []) as unknown as FiscalRuleRecord[], ctx);
}
