/**
 * Cenário fiscal de serviço: estrutura, catálogos e cálculo determinístico dos
 * tributos destacados na NFS-e (ISS, PIS/COFINS, retenções federais e IBS/CBS).
 *
 * Este arquivo é espelhado em `supabase/functions/_shared/service-scenario.ts`
 * para que a tela e a emissão cheguem exatamente aos mesmos valores.
 */

export type WithheldMode = "never" | "always" | "pj";

export interface ServiceScenarioIss {
  taxation_type: string;
  tax_location: string;
  rate: number;
  withheld_mode: WithheldMode;
  deductions_rate: number;
}

export interface ServiceScenarioPisCofins {
  cst: string;
  base_mode: "total" | "net" | "percent";
  base_percent: number;
  pis_rate: number;
  cofins_rate: number;
}

export interface ServiceScenarioRetention {
  rate: number;
  withheld_mode: WithheldMode;
  min_service_amount: number;
  min_tax_amount: number;
}

export interface ServiceScenarioRetencoes {
  social_description: string;
  ir: ServiceScenarioRetention;
  csll: ServiceScenarioRetention;
  pis: ServiceScenarioRetention;
  cofins: ServiceScenarioRetention;
  inss: ServiceScenarioRetention;
}

export interface ServiceScenarioIbsCbs {
  enabled: boolean;
  cst: string;
  class_trib: string;
  nbs: string;
  operation_code: string;
  /** Uso/consumo pessoal (NT 2025.002). Falso para prestação normal de serviço. */
  personal_use: boolean;
  /** Tipo de operação (ente governamental / bem imóvel). Vazio = não informar. */
  operation_type: string;
  base_mode: "total" | "net";
  reimbursement_amount: number;
  cbs_rate: number;
  cbs_reduction: number;
  ibs_uf_rate: number;
  ibs_uf_reduction: number;
  ibs_mun_rate: number;
  ibs_mun_reduction: number;
}

export interface ServiceFiscalScenario {
  id: string;
  company_id: string;
  nome: string;
  descricao: string | null;
  regime: string;
  ativo: boolean;
  is_default: boolean;
  iss: ServiceScenarioIss;
  pis_cofins: ServiceScenarioPisCofins;
  retencoes: ServiceScenarioRetencoes;
  ibs_cbs: ServiceScenarioIbsCbs;
  created_at: string;
  updated_at: string;
}

export const SERVICE_REGIMES = [
  { value: "simples_nacional", label: "Simples Nacional" },
  { value: "lucro_presumido", label: "Lucro Presumido" },
  { value: "lucro_real", label: "Lucro Real" },
  { value: "mei", label: "MEI" },
] as const;

/** Descrição das contribuições sociais retidas (campo do layout nacional). */
export const SOCIAL_WITHHELD_DESCRIPTIONS = [
  { value: "0", label: "0 - PIS/COFINS/CSLL Não Retidos" },
  { value: "1", label: "1 - Retido pelo Tomador" },
  { value: "2", label: "2 - PIS/COFINS Não Retidos" },
  { value: "3", label: "3 - CSLL Não Retida" },
  { value: "4", label: "4 - Retido pela Administração Pública" },
] as const;

export const CST_PIS_COFINS = [
  { value: "1", label: "1 - Operação Tributável com Alíquota Básica" },
  { value: "2", label: "2 - Operação Tributável com Alíquota Diferenciada" },
  { value: "3", label: "3 - Operação Tributável com Alíquota por Unidade" },
  { value: "4", label: "4 - Operação Tributável Monofásica - Revenda a Alíquota Zero" },
  { value: "5", label: "5 - Operação Tributável por Substituição Tributária" },
  { value: "6", label: "6 - Operação Tributável a Alíquota Zero" },
  { value: "7", label: "7 - Operação Isenta da Contribuição" },
  { value: "8", label: "8 - Operação sem Incidência da Contribuição" },
  { value: "9", label: "9 - Operação com Suspensão da Contribuição" },
  { value: "49", label: "49 - Outras Operações de Saída" },
] as const;

export const IBS_CBS_CST = [
  { value: "000", label: "000 - Tributação integral" },
  { value: "200", label: "200 - Alíquota reduzida" },
  { value: "400", label: "400 - Isenção" },
  { value: "410", label: "410 - Imunidade / não incidência" },
  { value: "550", label: "550 - Suspensão" },
  { value: "620", label: "620 - Tributação monofásica" },
] as const;

export const BASE_MODES = [
  { value: "total", label: "Valor total do serviço" },
  { value: "net", label: "Valor líquido (menos deduções e descontos)" },
  { value: "percent", label: "Percentual do valor do serviço" },
] as const;

export const WITHHELD_MODES = [
  { value: "never", label: "Nunca reter" },
  { value: "always", label: "Sempre reter" },
  { value: "pj", label: "Reter quando o tomador for PJ" },
] as const;

const n = (v: unknown, fallback = 0) => {
  const parsed = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : fallback;
};
const round2 = (v: number) => Math.round((Number(v) || 0) * 100) / 100;

export const emptyRetention = (): ServiceScenarioRetention => ({
  rate: 0, withheld_mode: "never", min_service_amount: 0, min_tax_amount: 0,
});

/** Normaliza um registro cru do banco (jsonb parcial) para a estrutura completa. */
export function normalizeScenario(row: any): ServiceFiscalScenario {
  const iss = row?.iss ?? {};
  const pc = row?.pis_cofins ?? {};
  const ret = row?.retencoes ?? {};
  const ibs = row?.ibs_cbs ?? {};
  const retention = (src: any): ServiceScenarioRetention => ({
    rate: n(src?.rate),
    withheld_mode: (src?.withheld_mode ?? "never") as WithheldMode,
    min_service_amount: n(src?.min_service_amount),
    min_tax_amount: n(src?.min_tax_amount),
  });
  return {
    id: row?.id,
    company_id: row?.company_id,
    nome: row?.nome ?? "",
    descricao: row?.descricao ?? null,
    regime: row?.regime ?? "lucro_presumido",
    ativo: row?.ativo ?? true,
    is_default: row?.is_default ?? false,
    iss: {
      taxation_type: iss.taxation_type ?? "taxationInMunicipality",
      tax_location: iss.tax_location ?? "companyMunicipality",
      rate: n(iss.rate),
      withheld_mode: (iss.withheld_mode ?? "never") as WithheldMode,
      deductions_rate: n(iss.deductions_rate),
    },
    pis_cofins: {
      cst: pc.cst ?? "",
      base_mode: (pc.base_mode ?? "total") as ServiceScenarioPisCofins["base_mode"],
      base_percent: n(pc.base_percent, 100),
      pis_rate: n(pc.pis_rate),
      cofins_rate: n(pc.cofins_rate),
    },
    retencoes: {
      social_description: ret.social_description ?? "0",
      ir: retention(ret.ir), csll: retention(ret.csll), pis: retention(ret.pis),
      cofins: retention(ret.cofins), inss: retention(ret.inss),
    },
    ibs_cbs: {
      enabled: ibs.enabled ?? false,
      cst: ibs.cst ?? "000",
      class_trib: ibs.class_trib ?? "",
      nbs: ibs.nbs ?? "",
      operation_code: ibs.operation_code ?? "",
      personal_use: ibs.personal_use === true,
      operation_type: ibs.operation_type ?? "",
      base_mode: (ibs.base_mode ?? "net") as ServiceScenarioIbsCbs["base_mode"],
      reimbursement_amount: n(ibs.reimbursement_amount),
      cbs_rate: n(ibs.cbs_rate),
      cbs_reduction: n(ibs.cbs_reduction),
      ibs_uf_rate: n(ibs.ibs_uf_rate),
      ibs_uf_reduction: n(ibs.ibs_uf_reduction),
      ibs_mun_rate: n(ibs.ibs_mun_rate),
      ibs_mun_reduction: n(ibs.ibs_mun_reduction),
    },
    created_at: row?.created_at,
    updated_at: row?.updated_at,
  };
}

export interface ScenarioComputeInput {
  amount: number;
  deductions?: number;
  discount?: number;
  receiverIsCompany?: boolean;
}

export interface ScenarioComputeResult {
  netBase: number;
  iss: {
    rate: number; base: number; amount: number; withheld: boolean;
    /** false = alíquota não pode ser informada na DPS (prestador não optante do Simples). */
    informed: boolean;
    taxation_type: string; tax_location: string;
  };
  pisCofins: {
    cst: string; base: number;
    pisRate: number; pisAmount: number; cofinsRate: number; cofinsAmount: number;
  };
  retentions: {
    social_description: string;
    ir: { rate: number; amount: number; withheld: boolean };
    csll: { rate: number; amount: number; withheld: boolean };
    pis: { rate: number; amount: number; withheld: boolean };
    cofins: { rate: number; amount: number; withheld: boolean };
    inss: { rate: number; amount: number; withheld: boolean };
    socialWithheldTotal: number;
  };
  ibsCbs: null | {
    cst: string; class_trib: string; nbs: string; operation_code: string;
    base: number; reimbursement: number;
    cbsRate: number; cbsEffectiveRate: number; cbsAmount: number;
    ibsUfRate: number; ibsUfEffectiveRate: number; ibsUfAmount: number;
    ibsMunRate: number; ibsMunEffectiveRate: number; ibsMunAmount: number;
    ibsTotal: number;
  };
}

const shouldWithhold = (mode: WithheldMode, isCompany: boolean) =>
  mode === "always" || (mode === "pj" && isCompany);

const effective = (rate: number, reduction: number) => round2(rate * (1 - n(reduction) / 100) * 100) / 100;

/**
 * O Ambiente Nacional da NFS-e só aceita alíquota de ISS informada na DPS quando o
 * prestador é optante do Simples Nacional. Nos demais regimes o município aplica a alíquota.
 */
export const issRateAllowed = (regime: string | null | undefined) =>
  regime === "simples_nacional" || regime === "mei";

/**
 * A descrição das contribuições sociais retidas declara na DPS quais tributos NÃO são
 * retidos. Informar valor de um tributo declarado como não retido faz o Ambiente
 * Nacional rejeitar a nota (ex.: "0" com vRetCSLL preenchido).
 */
export function socialDescriptionLocks(description: string | null | undefined) {
  const d = String(description ?? "");
  return {
    csll: d === "0" || d === "3",
    pis: d === "0" || d === "2",
    cofins: d === "0" || d === "2",
  };
}

export function computeScenarioTaxes(
  scenario: ServiceFiscalScenario,
  input: ScenarioComputeInput,
): ScenarioComputeResult {
  const amount = n(input.amount);
  const isCompany = !!input.receiverIsCompany;
  const scenarioDeductions = round2((amount * n(scenario.iss.deductions_rate)) / 100);
  // Deduções informadas têm prioridade; em branco (undefined/null) usa o percentual do cenário.
  const deductions = input.deductions === undefined || input.deductions === null
    ? scenarioDeductions
    : n(input.deductions);
  const discount = n(input.discount);
  const netBase = round2(Math.max(amount - deductions - discount, 0));

  const issInformed = issRateAllowed(scenario.regime);
  const issBase = netBase;
  const issRate = issInformed ? n(scenario.iss.rate) : 0;
  const issAmount = issInformed ? round2((issBase * issRate) / 100) : 0;

  const pc = scenario.pis_cofins;
  const pcBase = pc.base_mode === "total"
    ? amount
    : pc.base_mode === "net"
      ? netBase
      : round2((amount * n(pc.base_percent, 100)) / 100);
  const pisAmount = round2((pcBase * n(pc.pis_rate)) / 100);
  const cofinsAmount = round2((pcBase * n(pc.cofins_rate)) / 100);

  const locks = socialDescriptionLocks(scenario.retencoes.social_description);
  const retention = (cfg: ServiceScenarioRetention, locked = false) => {
    const rate = n(cfg.rate);
    const raw = round2((amount * rate) / 100);
    const eligible = !locked
      && shouldWithhold(cfg.withheld_mode, isCompany)
      && amount >= n(cfg.min_service_amount)
      && raw >= n(cfg.min_tax_amount);
    // Tributo não retido não pode levar alíquota/valor para a nota.
    return { rate: eligible ? rate : 0, amount: eligible ? raw : 0, withheld: eligible };
  };

  const ir = retention(scenario.retencoes.ir);
  const csll = retention(scenario.retencoes.csll, locks.csll);
  const pisRet = retention(scenario.retencoes.pis, locks.pis);
  const cofinsRet = retention(scenario.retencoes.cofins, locks.cofins);
  const inss = retention(scenario.retencoes.inss);

  const ibsCfg = scenario.ibs_cbs;
  let ibsCbs: ScenarioComputeResult["ibsCbs"] = null;
  if (ibsCfg.enabled) {
    // Valor líquido do IBS/CBS: além de deduções e descontos, exclui os tributos
    // destacados na nota (PIS, COFINS e ISS quando informado).
    const ibsNetBase = round2(
      Math.max(netBase - pisAmount - cofinsAmount - (issInformed ? issAmount : 0), 0),
    );
    const base = round2(
      Math.max(
        (ibsCfg.base_mode === "total" ? amount : ibsNetBase) - n(ibsCfg.reimbursement_amount),
        0,
      ),
    );
    const cbsEff = effective(n(ibsCfg.cbs_rate), ibsCfg.cbs_reduction);
    const ufEff = effective(n(ibsCfg.ibs_uf_rate), ibsCfg.ibs_uf_reduction);
    const munEff = effective(n(ibsCfg.ibs_mun_rate), ibsCfg.ibs_mun_reduction);
    const ufAmount = round2((base * ufEff) / 100);
    const munAmount = round2((base * munEff) / 100);
    ibsCbs = {
      cst: ibsCfg.cst, class_trib: ibsCfg.class_trib, nbs: ibsCfg.nbs,
      operation_code: ibsCfg.operation_code,
      base, reimbursement: round2(n(ibsCfg.reimbursement_amount)),
      cbsRate: n(ibsCfg.cbs_rate), cbsEffectiveRate: cbsEff, cbsAmount: round2((base * cbsEff) / 100),
      ibsUfRate: n(ibsCfg.ibs_uf_rate), ibsUfEffectiveRate: ufEff, ibsUfAmount: ufAmount,
      ibsMunRate: n(ibsCfg.ibs_mun_rate), ibsMunEffectiveRate: munEff, ibsMunAmount: munAmount,
      ibsTotal: round2(ufAmount + munAmount),
    };
  }

  return {
    netBase,
    iss: {
      rate: issRate, base: issBase, amount: issAmount, informed: issInformed,
      withheld: shouldWithhold(scenario.iss.withheld_mode, isCompany),
      taxation_type: scenario.iss.taxation_type,
      tax_location: scenario.iss.tax_location,
    },
    pisCofins: {
      cst: pc.cst, base: round2(pcBase),
      pisRate: n(pc.pis_rate), pisAmount, cofinsRate: n(pc.cofins_rate), cofinsAmount,
    },
    retentions: {
      social_description: scenario.retencoes.social_description,
      ir, csll, pis: pisRet, cofins: cofinsRet, inss,
      socialWithheldTotal: round2(csll.amount + pisRet.amount + cofinsRet.amount),
    },
    ibsCbs,
  };
}

/** Modelos por regime, oferecidos ao criar um cenário. */
export function scenarioTemplate(regime: string): Pick<
  ServiceFiscalScenario, "regime" | "iss" | "pis_cofins" | "retencoes" | "ibs_cbs"
> {
  const baseIbs: ServiceScenarioIbsCbs = {
    enabled: false, cst: "000", class_trib: "000001", nbs: "", operation_code: "",
    personal_use: false, operation_type: "",
    base_mode: "net", reimbursement_amount: 0,
    cbs_rate: 0.9, cbs_reduction: 0,
    ibs_uf_rate: 0.1, ibs_uf_reduction: 0,
    ibs_mun_rate: 0, ibs_mun_reduction: 0,
  };
  const noRet = emptyRetention();

  if (regime === "simples_nacional" || regime === "mei") {
    return {
      regime,
      iss: {
        taxation_type: "taxationInMunicipality", tax_location: "companyMunicipality",
        rate: regime === "mei" ? 0 : 2, withheld_mode: "never", deductions_rate: 0,
      },
      pis_cofins: { cst: "49", base_mode: "total", base_percent: 100, pis_rate: 0, cofins_rate: 0 },
      retencoes: {
        social_description: "0",
        ir: { ...noRet }, csll: { ...noRet }, pis: { ...noRet }, cofins: { ...noRet }, inss: { ...noRet },
      },
      ibs_cbs: baseIbs,
    };
  }

  const isReal = regime === "lucro_real";
  return {
    regime,
    iss: {
      taxation_type: "taxationInMunicipality", tax_location: "companyMunicipality",
      // Não optante do Simples: a alíquota é aplicada pelo município, não vai na DPS.
      rate: 0, withheld_mode: "never", deductions_rate: 0,
    },
    pis_cofins: {
      cst: "1", base_mode: "total", base_percent: 100,
      pis_rate: isReal ? 1.65 : 0.65,
      cofins_rate: isReal ? 7.6 : 3,
    },
    retencoes: {
      social_description: "2",
      // IRRF 1,5% para PJ, dispensa de retenção abaixo de R$ 10,00.
      ir: { rate: 1.5, withheld_mode: "pj", min_service_amount: 0, min_tax_amount: 10 },
      // CSLL 1% + PIS 0,65% + COFINS 3% = 4,65%, dispensado abaixo de R$ 215,05.
      csll: { rate: 1, withheld_mode: "pj", min_service_amount: 215.05, min_tax_amount: 0 },
      pis: { rate: 0.65, withheld_mode: "pj", min_service_amount: 215.05, min_tax_amount: 0 },
      cofins: { rate: 3, withheld_mode: "pj", min_service_amount: 215.05, min_tax_amount: 0 },
      inss: { ...noRet },
    },
    ibs_cbs: baseIbs,
  };
}

export const blankScenario = () => ({
  nome: "",
  descricao: "",
  ativo: true,
  is_default: false,
  ...scenarioTemplate("lucro_presumido"),
});
