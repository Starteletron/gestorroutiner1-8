import { applyScenarioToItem, type MissingDetail } from "./applyScenario";
import { computeItemTaxes } from "./computeTaxes";
import type { FiscalRuleRecord } from "./resolveFiscalRule";

export type ColunaCenario =
  | "venda"
  | "consumidor_contribuinte"
  | "consumidor_nao_contribuinte";

/**
 * Campos fiscais base de um item do pedido: usa o cadastro do produto e,
 * na falta dele, os padrões fiscais da empresa.
 */
export const buildItemFiscalBase = (
  item: any,
  productsMap: Record<string, any>,
  fiscalDefaults: Record<string, any> = {},
) => {
  const prod = productsMap[item?.product_id] || {};
  const d = fiscalDefaults || {};
  return {
    ncm: prod.ncm || "",
    cfop: prod.cfop || d.default_cfop_interno || "",
    cest: prod.cest || "",
    codigo_fiscal: prod.codigo_fiscal || "",
    origem: prod.origem ?? (d.default_icms_origin ?? "0"),
    cst_icms: prod.cst_icms || d.default_icms_cst || d.default_icms_csosn || "",
    aliquota_icms: prod.aliquota_icms ?? "",
    cst_pis: prod.cst_pis || d.default_pis_cst || "",
    aliquota_pis: prod.aliquota_pis ?? "",
    cst_cofins: prod.cst_cofins || d.default_cofins_cst || "",
    aliquota_cofins: prod.aliquota_cofins ?? "",
    cst_ibs: prod.cst_ibs || "",
    aliquota_ibs: prod.aliquota_ibs ?? "",
    cst_cbs: prod.cst_cbs || "",
    aliquota_cbs: prod.aliquota_cbs ?? "",
    codigo_beneficio_fiscal: prod.codigo_beneficio_fiscal || "",
    gtin: prod.gtin || "",
    peso_liquido: prod.peso_liquido ?? "",
    peso_bruto: prod.peso_bruto ?? "",
    tipo_base_icms: prod.tipo_base_icms || "integral",
    modalidade_bc_icms: prod.modalidade_bc_icms ?? "3",
    reducao_bc_icms: prod.reducao_bc_icms ?? "0",
    cst_icms_st: prod.cst_icms_st || "",
    modalidade_bc_icms_st: prod.modalidade_bc_icms_st ?? "4",
    mva_icms_st: prod.mva_icms_st ?? "",
    reducao_bc_icms_st: prod.reducao_bc_icms_st ?? "0",
    aliquota_icms_st: prod.aliquota_icms_st ?? "",
    percentual_fcp: prod.percentual_fcp ?? "",
    percentual_fcp_st: prod.percentual_fcp_st ?? "",
    pis_bc_modalidade: prod.pis_bc_modalidade ?? "",
    cofins_bc_modalidade: prod.cofins_bc_modalidade ?? "",
  };
};

export interface ValidateEmissionInput {
  customer: any;
  items: any[];
  docType?: "NFE" | "NFCE";
  getFiscal: (item: any) => any;
  productsMap: Record<string, any>;
}

/** Validações de cadastro (cliente e itens) antes de emitir a nota. */
export const validateEmission = ({
  customer,
  items,
  docType = "NFE",
  getFiscal,
  productsMap,
}: ValidateEmissionInput): string[] => {
  const errors: string[] = [];
  const cust: any = customer || {};
  const doc = String(cust?.cpf_cnpj || "").replace(/\D/g, "");
  const indicadorIe = String(cust?.indicador_ie || "9");
  const isNaoContribuinte = indicadorIe === "9";
  const isConsumidorFinal =
    String(cust?.categoria || "").toLowerCase().includes("final") ||
    (String(cust?.tipo_pessoa || "").toLowerCase() === "fisica" && !doc);
  const cpfOptional = docType === "NFCE" && (isNaoContribuinte || isConsumidorFinal || !cust?.nome);
  if (!cpfOptional) {
    if (!cust?.cpf_cnpj) errors.push("Cliente sem CPF/CNPJ cadastrado.");
    if (doc && doc.length !== 11 && doc.length !== 14) errors.push("CPF/CNPJ do cliente é inválido.");
  } else if (doc && doc.length !== 11 && doc.length !== 14) {
    errors.push("CPF/CNPJ informado é inválido.");
  }
  if (
    docType !== "NFCE" &&
    (!cust?.endereco_rua || !cust?.endereco_cidade || !cust?.endereco_uf || !cust?.endereco_cep)
  ) {
    errors.push("Endereço do cliente incompleto (rua, cidade, UF e CEP).");
  }
  items.forEach((item: any, idx: number) => {
    const f = getFiscal(item);
    const prod = productsMap[item.product_id] || {};
    const label = item.produto_nome || `Item ${idx + 1}`;
    const ncm = String(f.ncm || prod.ncm || "").replace(/\D/g, "");
    if (ncm.length !== 8 || ncm === "00000000") errors.push(`${label}: NCM inválido; informe 8 dígitos.`);
    if (!(f.cfop || prod.cfop)) errors.push(`${label}: CFOP não informado.`);
    if (!(f.cst_icms || prod.cst_icms)) errors.push(`${label}: CST/CSOSN de ICMS não informado.`);
  });
  return errors;
};

export interface BuildEmissionItemsInput {
  items: any[];
  rules: FiscalRuleRecord[];
  scenario?: any;
  ufDestino: string | null;
  /** UF do emitente — usada como fallback quando o cliente não tem UF informada. */
  ufEmitente?: string | null;
  /** Quando o chamador já resolveu a UF e assumiu a do emitente, informe aqui. */
  ufAssumida?: boolean;
  /** Documento: na NFC-e a operação é sempre interna no estado do emitente. */
  docType?: "NFE" | "NFCE";
  coluna: ColunaCenario;
  consumidorFinal: boolean;
  /** Campos fiscais base do item (cadastro / edições manuais). */
  getFiscal: (item: any) => any;
  /** Itens cujos campos fiscais foram editados manualmente e não devem ser sobrescritos. */
  dirtyFiscal?: Record<string, boolean>;
}

const TAX_LABEL: Record<string, string> = {
  cfop: "CFOP",
  icms: "ICMS",
  pis: "PIS",
  cofins: "COFINS",
};

const COLUMN_LABEL: Record<string, string> = {
  venda: "Venda / Revenda",
  consumidor_contribuinte: "Consumidor Final Contribuinte",
  consumidor_nao_contribuinte: "Consumidor Final Não Contribuinte",
  geral: "Geral",
};

const columnLabel = (key?: string | null) =>
  key ? COLUMN_LABEL[key] || key : "coluna não identificada";

/**
 * UF efetiva do destino: usa a UF do cliente e, quando ausente, assume a UF
 * do emitente (obrigatório na NFC-e, que é sempre operação interna).
 */
export const resolveUfDestino = (opts: {
  customerUf?: string | null;
  ufEmitente?: string | null;
  docType?: "NFE" | "NFCE";
}): { ufDestino: string | null; ufAssumida: boolean } => {
  const cliente = String(opts.customerUf || "").trim().toUpperCase() || null;
  if (cliente) return { ufDestino: cliente, ufAssumida: false };
  const emitente = String(opts.ufEmitente || "").trim().toUpperCase() || null;
  if (emitente) return { ufDestino: emitente, ufAssumida: true };
  return { ufDestino: null, ufAssumida: false };
};

/** Monta as mensagens de pendência explicando o motivo real de cada imposto faltante. */
const buildPendenciaMessages = (
  label: string,
  ncm: string,
  details: MissingDetail[],
  ctx: { ufDestino: string | null; ufAssumida: boolean; docType: "NFE" | "NFCE" },
): string[] => {
  const messages: string[] = [];
  const byReason = (reason: MissingDetail["reason"]) =>
    details.filter((d) => d.reason === reason);

  const ufItems = byReason("uf_mismatch");
  if (ufItems.length) {
    const impostos = ufItems.map((d) => TAX_LABEL[d.tax] || d.tax).join(", ");
    const ufRegra = ufItems.find((d) => d.configuredUf)?.configuredUf || "—";
    const destino = ctx.ufAssumida
      ? `o cliente está sem UF informada (assumida a UF do emitente "${ctx.ufDestino}")`
      : ctx.ufDestino
        ? `o destino está "${ctx.ufDestino}"`
        : "o destino está sem UF informada";
    const nota =
      ctx.ufAssumida && ctx.docType === "NFCE"
        ? " (Na NFC-e, a UF da empresa foi assumida automaticamente)."
        : "";
    messages.push(
      `${label}: As regras de ${impostos} no cenário exigem UF "${ufRegra}", mas ${destino}.${nota}`,
    );
  }

  const colItems = byReason("column_mismatch");
  if (colItems.length) {
    const impostos = colItems.map((d) => TAX_LABEL[d.tax] || d.tax).join(", ");
    const preenchidas = Array.from(
      new Set(
        colItems.flatMap((d) => d.configuredColumns || []).map((c) => columnLabel(c)),
      ),
    );
    const esperada = columnLabel(colItems[0]?.expectedColumn);
    messages.push(
      `${label}: A regra de ${impostos} está preenchida apenas para "${preenchidas.join(", ") || "outra coluna"}", mas a operação atual é "${esperada}". Preencha a coluna correspondente no cenário.`,
    );
  }

  const noRule = byReason("no_rule");
  if (noRule.length) {
    const impostos = noRule.map((d) => TAX_LABEL[d.tax] || d.tax).join(", ");
    messages.push(
      `${label}: NCM ${ncm || "não informado"} não possui regra de ${impostos} cadastrada no cenário selecionado.`,
    );
  }

  return messages;
};

/** Versão pública para telas que exibem o diagnóstico item a item. */
export const formatMissingDetails = (
  label: string,
  ncm: string,
  details: MissingDetail[],
  ctx: { ufDestino: string | null; ufAssumida?: boolean; docType?: "NFE" | "NFCE" },
): string[] =>
  buildPendenciaMessages(label, ncm, details, {
    ufDestino: ctx.ufDestino,
    ufAssumida: !!ctx.ufAssumida,
    docType: ctx.docType || "NFE",
  });

/**
 * Resolve o cenário fiscal item a item e devolve o payload de emissão
 * (campos fiscais + impostos calculados), as pendências e as informações
 * complementares que devem ir para a nota.
 */
export const buildEmissionItems = ({
  items,
  rules,
  scenario,
  ufDestino,
  ufEmitente = null,
  ufAssumida: ufAssumidaInformada,
  docType = "NFE",
  coluna,
  consumidorFinal,
  getFiscal,
  dirtyFiscal = {},
}: BuildEmissionItemsInput) => {
  const infos: string[] = [];
  const infoCenario =
    String(scenario?.info_complementar ?? "").trim() || String(scenario?.descricao ?? "").trim();
  if (infoCenario) infos.push(infoCenario);
  const pendencias: string[] = [];

  // UF efetiva: cliente → emitente (fallback). Na NFC-e a operação é interna.
  const resolvida = resolveUfDestino({
    customerUf: ufDestino,
    ufEmitente,
    docType,
  });
  const ufEfetiva = resolvida.ufDestino;
  const ufAssumida = ufAssumidaInformada ?? resolvida.ufAssumida;

  const payloadItems = items.map((item: any, idx: number) => {
    const base = getFiscal(item);
    const label = item.produto_nome || item.product_name || `Item ${idx + 1}`;
    let fiscal = base;
    if (rules.length > 0) {
      const result = applyScenarioToItem(rules, {
        productId: item.product_id || null,
        ncm: base.ncm || null,
        ufDestino: ufEfetiva,
        coluna,
        consumidorFinal,
      });
      result.infoComplementar.forEach((t) => {
        if (!infos.includes(t)) infos.push(t);
      });
      fiscal = dirtyFiscal[item.id] ? base : { ...base, ...result.fields };
      const faltando = result.missing.filter((m) => !!TAX_LABEL[m]);
      if (!dirtyFiscal[item.id] && faltando.length) {
        const details = (result.missingDetails || []).filter((d) => !!TAX_LABEL[d.tax]);
        const ncm = String(base.ncm || "").replace(/\D/g, "");
        if (details.length > 0) {
          pendencias.push(
            ...buildPendenciaMessages(label, ncm, details, {
              ufDestino: ufEfetiva,
              ufAssumida,
              docType,
            }),
          );
        } else {
          pendencias.push(
            `${label}: sem regra de ${faltando.map((m) => TAX_LABEL[m]).join(", ")} no cenário.`,
          );
        }
      }
    }
    const taxes = computeItemTaxes({ valor: Number(item.preco_total || 0), fiscal });
    return {
      ...fiscal,
      sale_item_id: item.id,
      item_id: item.id,
      computed: {
        totalItem: taxes.valorItem,
        icmsBaseTax: taxes.icms.base,
        icmsRate: taxes.icms.aliquota,
        icmsAmount: taxes.icms.valor,
        icmsBaseTaxReduction: taxes.reducaoBaseIcms,
        fcpRate: taxes.fcp.aliquota,
        fcpAmount: taxes.fcp.valor,
        icmsStBaseTax: taxes.icmsSt.base,
        icmsStRate: taxes.icmsSt.aliquota,
        icmsStAmount: taxes.icmsSt.valor,
        fcpStRate: taxes.fcpSt.aliquota,
        fcpStAmount: taxes.fcpSt.valor,
        ipiRate: taxes.ipi.aliquota,
        ipiBaseTax: taxes.ipi.base,
        ipiAmount: taxes.ipi.valor,
        pisBaseTax: taxes.pis.base,
        pisRate: taxes.pis.aliquota,
        pisAmount: taxes.pis.valor,
        cofinsBaseTax: taxes.cofins.base,
        cofinsRate: taxes.cofins.aliquota,
        cofinsAmount: taxes.cofins.valor,
      },
    };
  });

  return { items: payloadItems, pendencias, infos, cenario: scenario };
};

/** Coluna do cenário a partir dos indicadores da nota. */
export const resolveColunaCenario = (
  consumidorFinal: boolean,
  contribuinte: boolean,
): ColunaCenario =>
  consumidorFinal
    ? contribuinte
      ? "consumidor_contribuinte"
      : "consumidor_nao_contribuinte"
    : "venda";
