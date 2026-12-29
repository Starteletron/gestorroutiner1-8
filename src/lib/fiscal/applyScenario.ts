import {
  diagnoseRule,
  pickRule,
  type FiscalRuleRecord,
  type RuleLevel,
  type RuleMissReason,
} from "./resolveFiscalRule";
import { normalizeCfop, type TaxType } from "./catalogs";

export interface ScenarioItemContext {
  productId?: string | null;
  ncm?: string | null;
  ufDestino?: string | null;
  /** Coluna do formulário: venda | consumidor_contribuinte | consumidor_nao_contribuinte */
  coluna: "venda" | "consumidor_contribuinte" | "consumidor_nao_contribuinte";
  /** Quando true, usa o CFOP de consumo final quando disponível */
  consumidorFinal?: boolean;
}

export interface MissingDetail {
  tax: TaxType;
  reason: RuleMissReason;
  expectedUf?: string;
  configuredUf?: string;
  expectedColumn?: string;
  configuredColumns?: string[];
}

export interface ScenarioApplyResult {
  /** Campos fiscais no formato usado pela emissão do pedido */
  fields: Record<string, any>;
  /** Impostos que não possuem regra configurada no cenário para este item */
  missing: TaxType[];
  /** Diagnóstico de cada imposto pendente (UF divergente, coluna vazia ou sem regra) */
  missingDetails: MissingDetail[];
  /** Origem da regra aplicada por imposto */
  levels: Partial<Record<TaxType, RuleLevel>>;
  /** Textos de "Informações complementares" das regras aplicadas (sem repetição) */
  infoComplementar: string[];
}

const num = (v: any) => (v === "" || v === null || v === undefined ? "" : String(v));

/** Uma coluna só é considerada configurada quando tem algum valor preenchido. */
const hasValues = (obj: any) =>
  !!obj &&
  typeof obj === "object" &&
  Object.values(obj).some((v) => v !== "" && v !== null && v !== undefined && v !== false);

function params(
  rules: FiscalRuleRecord[],
  taxType: TaxType,
  ctx: ScenarioItemContext,
  levels?: Partial<Record<TaxType, RuleLevel>>,
  details?: MissingDetail[],
  required = false,
): { common: Record<string, any>; column: Record<string, any>; sections: Record<string, any> } | null {
  const resolved = pickRule(rules, {
    taxType,
    productId: ctx.productId,
    ncm: ctx.ncm,
    ufDestino: ctx.ufDestino,
  });
  if (!resolved.rule || !resolved.params) {
    if (levels) levels[taxType] = "nao_configurado";
    if (details && required) {
      const diag = diagnoseRule(rules, {
        taxType,
        productId: ctx.productId,
        ncm: ctx.ncm,
        ufDestino: ctx.ufDestino,
      });
      details.push({
        tax: taxType,
        reason: diag.reason,
        expectedUf: ctx.ufDestino || undefined,
        configuredUf: diag.configuredUf,
        expectedColumn: ctx.coluna,
        configuredColumns: diag.configuredColumns,
      });
    }
    return null;
  }
  if (levels) levels[taxType] = resolved.level;
  const p: any = resolved.params || {};
  const columns = p.columns || {};
  const candidatas = [columns[ctx.coluna], columns.venda, columns.geral];
  const column = candidatas.find(hasValues);
  if (!column) {
    // Regra encontrada, mas nenhuma coluna aplicável à operação está preenchida.
    const configuredColumns = Object.entries(columns)
      .filter(([, value]) => hasValues(value))
      .map(([key]) => key);
    if (details && required) {
      details.push({
        tax: taxType,
        reason: configuredColumns.length > 0 ? "column_mismatch" : "no_rule",
        expectedUf: ctx.ufDestino || undefined,
        expectedColumn: ctx.coluna,
        configuredColumns,
      });
    }
    if (required) return null;
    return { common: p.common || {}, column: {}, sections: p.sections || {} };
  }
  return { common: p.common || {}, column, sections: p.sections || {} };
}

/**
 * Resolve as regras do cenário fiscal para um item e devolve os campos
 * fiscais prontos para a emissão da NF-e do pedido.
 */
export function applyScenarioToItem(
  rules: FiscalRuleRecord[],
  ctx: ScenarioItemContext,
): ScenarioApplyResult {
  const fields: Record<string, any> = {};
  const missing: TaxType[] = [];
  const missingDetails: MissingDetail[] = [];
  const levels: Partial<Record<TaxType, RuleLevel>> = {};

  // CFOP — aceita apenas o código numérico; descrições salvas por engano são
  // convertidas pelo catálogo ou ignoradas.
  const cfop = params(rules, "cfop", ctx, levels, missingDetails, true);
  if (cfop) {
    const raw = ctx.consumidorFinal
      ? cfop.column.cfop_consumo_final || cfop.column.cfop_venda
      : cfop.column.cfop_venda || cfop.column.cfop_consumo_final;
    const value = normalizeCfop(raw);
    if (value) fields.cfop = value;
    else {
      missing.push("cfop");
      missingDetails.push({
        tax: "cfop",
        reason: "column_mismatch",
        expectedUf: ctx.ufDestino || undefined,
        expectedColumn: ctx.coluna,
        configuredColumns: Object.keys(cfop.column || {}),
      });
    }
  } else {
    missing.push("cfop");
  }

  // ICMS
  const icms = params(rules, "icms", ctx, levels, missingDetails, true);
  if (icms) {
    const simples = icms.sections?.simples_nacional || {};
    const cst = icms.column.cst || simples.csosn;
    if (cst) fields.cst_icms = String(cst);
    if (icms.column.aliquota !== undefined && icms.column.aliquota !== "") {
      fields.aliquota_icms = num(icms.column.aliquota);
    }
    if (icms.column.modalidade_bc !== undefined && icms.column.modalidade_bc !== "") {
      fields.modalidade_bc_icms = String(icms.column.modalidade_bc);
    }
    // Sempre normaliza a redução de base a partir do cenário (evita herdar
    // o valor antigo do cadastro do produto quando a regra não reduz a base).
    const reducao = Number(String(icms.column.reducao_bc ?? "").replace(",", ".")) || 0;
    fields.reducao_bc_icms = reducao ? String(reducao) : "0";
    const cstStr = String(cst || "");
    if (["40", "41", "50", "60"].includes(cstStr)) {
      fields.tipo_base_icms = cstStr === "60" ? "st" : "isenta";
    } else {
      fields.tipo_base_icms = reducao > 0 ? "reduzida" : "integral";
    }
    if (icms.column.codigo_beneficio) fields.codigo_beneficio_fiscal = String(icms.column.codigo_beneficio);
  } else {
    missing.push("icms");
  }

  // ICMS-ST
  const st = params(rules, "icms_st", ctx, levels);
  if (st) {
    if (st.column.cst) fields.cst_icms_st = String(st.column.cst);
    if (st.column.modalidade_bc_st !== undefined && st.column.modalidade_bc_st !== "") {
      fields.modalidade_bc_icms_st = String(st.column.modalidade_bc_st);
    }
    if (st.column.mva !== undefined && st.column.mva !== "") fields.mva_icms_st = num(st.column.mva);
    const reducaoSt = Number(String(st.column.reducao_bc_st ?? "").replace(",", ".")) || 0;
    fields.reducao_bc_icms_st = reducaoSt ? String(reducaoSt) : "0";
    if (st.column.aliquota_st !== undefined && st.column.aliquota_st !== "") {
      fields.aliquota_icms_st = num(st.column.aliquota_st);
    }
  }

  // PIS / COFINS
  const pis = params(rules, "pis", ctx, levels, missingDetails, true);
  if (pis) {
    if (pis.column.cst) fields.cst_pis = String(pis.column.cst);
    if (pis.column.aliquota !== undefined && pis.column.aliquota !== "") fields.aliquota_pis = num(pis.column.aliquota);
  } else {
    missing.push("pis");
  }

  const cofins = params(rules, "cofins", ctx, levels, missingDetails, true);
  if (cofins) {
    if (cofins.column.cst) fields.cst_cofins = String(cofins.column.cst);
    if (cofins.column.aliquota !== undefined && cofins.column.aliquota !== "") {
      fields.aliquota_cofins = num(cofins.column.aliquota);
    }
  } else {
    missing.push("cofins");
  }

  // FCP
  const fcp = params(rules, "fcp", ctx, levels);
  if (fcp) {
    const p = fcp.column.aliquota_fcp;
    if (p !== undefined && p !== "") fields.percentual_fcp = num(p);
    const pst = fcp.column.aliquota_fcp_st;
    if (pst !== undefined && pst !== "") fields.percentual_fcp_st = num(pst);
  }

  // IPI
  const ipi = params(rules, "ipi", ctx, levels);
  if (ipi) {
    if (ipi.column.cst) fields.cst_ipi = String(ipi.column.cst);
    if (ipi.column.aliquota !== undefined && ipi.column.aliquota !== "") {
      fields.aliquota_ipi = num(ipi.column.aliquota);
    }
  }

  const infoComplementar: string[] = [];
  for (const r of [cfop, icms, st, pis, cofins, fcp, ipi]) {
    const texto = String(r?.common?.info_complementar ?? "").trim();
    if (texto && !infoComplementar.includes(texto)) infoComplementar.push(texto);
  }

  return { fields, missing, missingDetails, levels, infoComplementar };
}
