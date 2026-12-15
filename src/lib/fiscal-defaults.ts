// Defaults usados quando o tenant ainda não possui um registro em fiscal_settings.
// Evita bloquear a emissão de nota quando a empresa já está configurada na aba Fiscal.
export const DEFAULT_FISCAL_SETTINGS = {
  is_default: true,
  environment: "sandbox",
  default_cfop_interno: "5102",
  default_cfop_interestadual: "6102",
  default_icms_origin: 0,
  default_icms_cst: null as string | null,
  default_icms_csosn: "102",
  default_pis_cst: "07",
  default_cofins_cst: "07",
  default_iss_rate: 0.05,
};

export type FiscalSettingsLike = Record<string, any>;

export const getFiscalDefaults = (regime?: string | null): FiscalSettingsLike => {
  const regimeNorm = String(regime || "").trim().toLowerCase();
  const isSimples = regimeNorm.includes("simples");

  return {
    ...DEFAULT_FISCAL_SETTINGS,
    default_icms_cst: isSimples ? null : "00",
    default_icms_csosn: isSimples ? "102" : null,
    is_default: true,
  };
};


export const withFiscalDefaults = (
  row: FiscalSettingsLike | null | undefined,
  regime?: string | null,
): FiscalSettingsLike => {
  const defaults = getFiscalDefaults(regime);
  if (!row) return { ...defaults };
  const merged: FiscalSettingsLike = { ...defaults, ...row };
  for (const [k, v] of Object.entries(defaults)) {
    if (merged[k] === null || merged[k] === undefined || merged[k] === "") merged[k] = v;
  }
  if (row.default_icms_cst === null) merged.default_icms_cst = null;
  merged.is_default = !row.id;
  return merged;
};
