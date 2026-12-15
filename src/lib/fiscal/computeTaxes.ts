/**
 * Cálculo dos impostos de um item da NF-e a partir dos campos fiscais
 * resultantes do cenário fiscal (ou do cadastro do produto).
 * Função pura, apenas para conferência em tela.
 */

export interface TaxLine {
  base: number;
  aliquota: number;
  valor: number;
}

/** Detalhamento da redução de base (ICMS ou ICMS-ST). */
export interface ReducaoBaseDetalhe {
  /** Valor do item antes da redução (para ST, já com MVA). */
  baseBruta: number;
  /** Margem de dedução aplicada, em %. */
  percentualReducao: number;
  /** Valor em R$ deduzido da base. */
  valorReducao: number;
  /** Base efetiva após a redução. */
  baseReduzida: number;
}

export interface ItemTaxes {
  valorItem: number;
  /** Percentual de redução da base de cálculo do ICMS efetivamente aplicado. */
  reducaoBaseIcms: number;
  /** Detalhamento da redução de base do ICMS (presente quando há redução). */
  reducaoIcmsDetalhe?: ReducaoBaseDetalhe;
  /** Detalhamento da redução de base do ICMS-ST (presente quando há redução). */
  reducaoIcmsStDetalhe?: ReducaoBaseDetalhe;
  icms: TaxLine;
  icmsSt: TaxLine;
  fcp: TaxLine;
  fcpSt: TaxLine;
  ipi: TaxLine;
  pis: TaxLine;
  cofins: TaxLine;
  totalTributos: number;
}

/** CSTs de ICMS sem ICMS próprio a recolher. */
const ICMS_SEM_TRIBUTO = new Set([
  "30", "40", "41", "50", "51", "60",
  // CSOSN do Simples Nacional (não destacam ICMS próprio na nota)
  "101", "102", "103", "300", "400", "500", "900",
]);

/** CSTs de PIS/COFINS sem tributação. */
const PIS_COFINS_SEM_TRIBUTO = new Set([
  "04", "05", "06", "07", "08", "09", "70", "71", "72", "73", "74", "75",
]);

/** CSTs de IPI sem tributação. */
const IPI_SEM_TRIBUTO = new Set([
  "01", "02", "03", "04", "05", "51", "52", "53", "54", "55",
]);

const n = (v: any): number => {
  if (v === "" || v === null || v === undefined) return 0;
  const parsed = Number(String(v).replace(",", "."));
  return Number.isFinite(parsed) ? parsed : 0;
};

const round = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

const line = (base: number, aliquota: number, tributa: boolean): TaxLine => ({
  base: tributa ? round(base) : 0,
  aliquota,
  valor: tributa ? round((base * aliquota) / 100) : 0,
});

export interface ComputeTaxesInput {
  /** Valor total do item (quantidade x preço unitário, já com desconto). */
  valor: number;
  fiscal: Record<string, any>;
}

export function computeItemTaxes({ valor, fiscal }: ComputeTaxesInput): ItemTaxes {
  const valorItem = round(n(valor));
  const f = fiscal || {};

  const cstIcms = String(f.cst_icms || "").trim();
  const tipoBase = String(f.tipo_base_icms || "integral");
  const baseZerada = tipoBase === "isenta" || tipoBase === "nao_tributada" || tipoBase === "st";
  const icmsTributa =
    !baseZerada && !!cstIcms && !ICMS_SEM_TRIBUTO.has(cstIcms) && n(f.aliquota_icms) > 0;
  const reducaoIcms = baseZerada
    ? 100
    : tipoBase === "integral"
      ? 0
      : Math.min(Math.max(n(f.reducao_bc_icms), 0), 100);
  const baseIcms = valorItem * (1 - reducaoIcms / 100);
  const icms = line(baseIcms, n(f.aliquota_icms), icmsTributa);
  const reducaoAplicada = icmsTributa ? reducaoIcms : 0;
  const reducaoIcmsDetalhe: ReducaoBaseDetalhe | undefined =
    reducaoAplicada > 0 && reducaoAplicada < 100
      ? {
          baseBruta: valorItem,
          percentualReducao: reducaoAplicada,
          valorReducao: round(valorItem - baseIcms),
          baseReduzida: round(baseIcms),
        }
      : undefined;

  const fcp = line(baseIcms, n(f.percentual_fcp), icmsTributa && n(f.percentual_fcp) > 0);

  // ICMS-ST: base = (valor + MVA) com eventual redução ST
  const aliqSt = n(f.aliquota_icms_st);
  const mva = n(f.mva_icms_st);
  const reducaoSt = Math.min(Math.max(n(f.reducao_bc_icms_st), 0), 100);
  const baseStComMva = valorItem * (1 + mva / 100);
  const baseStBruta = baseStComMva * (1 - reducaoSt / 100);
  const stTributa = aliqSt > 0;
  const reducaoIcmsStDetalhe: ReducaoBaseDetalhe | undefined =
    stTributa && reducaoSt > 0 && reducaoSt < 100
      ? {
          baseBruta: round(baseStComMva),
          percentualReducao: reducaoSt,
          valorReducao: round(baseStComMva - baseStBruta),
          baseReduzida: round(baseStBruta),
        }
      : undefined;
  const valorStBruto = stTributa ? (baseStBruta * aliqSt) / 100 : 0;
  const icmsSt: TaxLine = {
    base: stTributa ? round(baseStBruta) : 0,
    aliquota: aliqSt,
    valor: stTributa ? round(Math.max(valorStBruto - icms.valor, 0)) : 0,
  };
  const fcpSt = line(baseStBruta, n(f.percentual_fcp_st), stTributa && n(f.percentual_fcp_st) > 0);

  const cstIpi = String(f.cst_ipi || "").trim();
  const ipiTributa = n(f.aliquota_ipi) > 0 && (!cstIpi || !IPI_SEM_TRIBUTO.has(cstIpi));
  const ipi = line(valorItem, n(f.aliquota_ipi), ipiTributa);

  const cstPis = String(f.cst_pis || "").trim();
  const pisTributa = n(f.aliquota_pis) > 0 && (!cstPis || !PIS_COFINS_SEM_TRIBUTO.has(cstPis));
  const pis = line(valorItem, n(f.aliquota_pis), pisTributa);

  const cstCofins = String(f.cst_cofins || "").trim();
  const cofinsTributa = n(f.aliquota_cofins) > 0 && (!cstCofins || !PIS_COFINS_SEM_TRIBUTO.has(cstCofins));
  const cofins = line(valorItem, n(f.aliquota_cofins), cofinsTributa);

  const totalTributos = round(
    icms.valor + icmsSt.valor + fcp.valor + fcpSt.valor + ipi.valor + pis.valor + cofins.valor,
  );

  return { valorItem, reducaoBaseIcms: reducaoAplicada, reducaoIcmsDetalhe, reducaoIcmsStDetalhe, icms, icmsSt, fcp, fcpSt, ipi, pis, cofins, totalTributos };
}

export const emptyTaxTotals = () => ({
  icms: 0, icmsSt: 0, fcp: 0, fcpSt: 0, ipi: 0, pis: 0, cofins: 0, total: 0,
});

export function sumTaxes(list: ItemTaxes[]) {
  return list.reduce((acc, t) => ({
    icms: round(acc.icms + t.icms.valor),
    icmsSt: round(acc.icmsSt + t.icmsSt.valor),
    fcp: round(acc.fcp + t.fcp.valor),
    fcpSt: round(acc.fcpSt + t.fcpSt.valor),
    ipi: round(acc.ipi + t.ipi.valor),
    pis: round(acc.pis + t.pis.valor),
    cofins: round(acc.cofins + t.cofins.valor),
    total: round(acc.total + t.totalTributos),
  }), emptyTaxTotals());
}
