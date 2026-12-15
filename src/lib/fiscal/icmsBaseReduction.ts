export type MerchandiseOrigin = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8";
export type ReductionMode = "taxable_percentage" | "effective_burden";
export type BaseCompositionMode = "operation_value" | "import_details";
export type CalculationMethod = "standard" | "gross_up";

export const MERCHANDISE_ORIGINS: ReadonlyArray<{ code: MerchandiseOrigin; description: string }> = [
  { code: "0", description: "Nacional, exceto as indicadas nos códigos 3, 4, 5 e 8" },
  { code: "1", description: "Estrangeira — Importação direta, exceto a indicada no código 6" },
  { code: "2", description: "Estrangeira — Adquirida no mercado interno, exceto a indicada no código 7" },
  { code: "3", description: "Nacional, com Conteúdo de Importação superior a 40% e inferior ou igual a 70%" },
  { code: "4", description: "Nacional, produzida conforme processos produtivos básicos previstos na legislação" },
  { code: "5", description: "Nacional, com Conteúdo de Importação inferior ou igual a 40%" },
  { code: "6", description: "Estrangeira — Importação direta, sem similar nacional, constante em lista da CAMEX e gás natural" },
  { code: "7", description: "Estrangeira — Adquirida no mercado interno, sem similar nacional, constante em lista da CAMEX e gás natural" },
  { code: "8", description: "Nacional, com Conteúdo de Importação superior a 70%" },
];

export type ImportComponentKey =
  | "products"
  | "freight"
  | "insurance"
  | "importDuty"
  | "ipi"
  | "pis"
  | "cofins"
  | "customsExpenses"
  | "otherValues";

export const IMPORT_COMPONENTS: ReadonlyArray<{ key: ImportComponentKey; label: string }> = [
  { key: "products", label: "Valor dos produtos" },
  { key: "freight", label: "Frete" },
  { key: "insurance", label: "Seguro" },
  { key: "importDuty", label: "Imposto de Importação (II)" },
  { key: "ipi", label: "IPI" },
  { key: "pis", label: "PIS" },
  { key: "cofins", label: "COFINS" },
  { key: "customsExpenses", label: "Despesas aduaneiras" },
  { key: "otherValues", label: "Outros valores" },
];

export interface ImportComponentValue {
  value: number;
  included: boolean;
}

export type ImportComposition = Record<ImportComponentKey, ImportComponentValue>;

export interface IcmsReductionInput {
  origin: MerchandiseOrigin;
  operationValue: number;
  nominalRate: number;
  reductionMode: ReductionMode;
  taxablePercentage?: number;
  effectiveBurden?: number;
  compositionMode: BaseCompositionMode;
  calculationMethod: CalculationMethod;
  importComposition: ImportComposition;
}

export interface CalculationMemoryLine {
  label: string;
  formula: string;
  result: number;
  format: "currency" | "percentage";
}

export interface IcmsReductionResult {
  origin: MerchandiseOrigin;
  originDescription: string;
  methodology: string;
  includedComponents: Array<{ label: string; value: number }>;
  componentsSubtotal: number;
  integralBase: number;
  taxablePercentage: number;
  reductionPercentage: number;
  reductionValue: number;
  reducedBase: number;
  nominalRate: number;
  icmsValue: number;
  effectiveBurden: number;
  memory: CalculationMemoryLine[];
}

const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const roundPercent = (value: number) => Math.round((value + Number.EPSILON) * 1_000_000) / 1_000_000;

export function getOrigin(origin: MerchandiseOrigin) {
  return MERCHANDISE_ORIGINS.find((item) => item.code === origin) ?? MERCHANDISE_ORIGINS[0];
}

export function calculateTaxablePercentage(mode: ReductionMode, taxablePercentage: number, effectiveBurden: number, nominalRate: number) {
  if (mode === "taxable_percentage") return taxablePercentage;
  return nominalRate > 0 ? (effectiveBurden / nominalRate) * 100 : 0;
}

export function calculateImportSubtotal(composition: ImportComposition) {
  return IMPORT_COMPONENTS.reduce((total, component) => {
    const item = composition[component.key];
    return total + (item.included ? item.value : 0);
  }, 0);
}

export function calculateIcmsBase(subtotal: number, method: CalculationMethod, nominalRate: number) {
  if (method === "standard") return subtotal;
  const divisor = 1 - (nominalRate / 100);
  if (divisor <= 0) throw new Error("A combinação de alíquota e percentual da base não permite o cálculo por dentro.");
  return subtotal / divisor;
}

export function calculateReducedBase(integralBase: number, taxablePercentage: number) {
  return integralBase * (taxablePercentage / 100);
}

export function calculateIcms(reducedBase: number, nominalRate: number) {
  return reducedBase * (nominalRate / 100);
}

export function calculateEffectiveBurden(icmsValue: number, referenceValue: number) {
  return referenceValue > 0 ? (icmsValue / referenceValue) * 100 : 0;
}

export function calculateIcmsReduction(input: IcmsReductionInput): IcmsReductionResult {
  if (input.operationValue < 0 || input.nominalRate <= 0) throw new Error("Informe um valor não negativo e uma alíquota maior que zero.");

  const taxablePercentage = calculateTaxablePercentage(
    input.reductionMode,
    input.taxablePercentage ?? 0,
    input.effectiveBurden ?? 0,
    input.nominalRate,
  );
  if (taxablePercentage < 0 || taxablePercentage > 100) throw new Error("O percentual tributável da base deve ficar entre 0% e 100%.");

  const usesImportComposition = input.origin === "6" && input.compositionMode === "import_details";
  const includedComponents = usesImportComposition
    ? IMPORT_COMPONENTS.filter((component) => input.importComposition[component.key].included).map((component) => ({
        label: component.label,
        value: input.importComposition[component.key].value,
      }))
    : [{ label: "Valor da operação", value: input.operationValue }];
  if (includedComponents.some((component) => component.value < 0)) throw new Error("Os componentes da base não podem ser negativos.");

  const componentsSubtotal = usesImportComposition ? calculateImportSubtotal(input.importComposition) : input.operationValue;
  const method = usesImportComposition ? input.calculationMethod : "standard";
  const integralBaseRaw = calculateIcmsBase(componentsSubtotal, method, input.nominalRate);
  const reducedBaseRaw = calculateReducedBase(integralBaseRaw, taxablePercentage);
  const icmsValueRaw = calculateIcms(reducedBaseRaw, input.nominalRate);
  const integralBase = roundMoney(integralBaseRaw);
  const reducedBase = roundMoney(reducedBaseRaw);
  const icmsValue = roundMoney(icmsValueRaw);
  const reductionPercentage = roundPercent(100 - taxablePercentage);
  const reductionValue = roundMoney(integralBaseRaw - reducedBaseRaw);
  const effectiveBurden = roundPercent(calculateEffectiveBurden(icmsValueRaw, integralBaseRaw));
  const memory: CalculationMemoryLine[] = [];

  if (usesImportComposition) {
    memory.push({
      label: "Soma dos componentes incluídos",
      formula: includedComponents.length ? includedComponents.map((item) => item.value.toFixed(2)).join(" + ") : "0",
      result: roundMoney(componentsSubtotal),
      format: "currency",
    });
  }
  if (method === "gross_up") {
    memory.push({
      label: "Base integral por dentro",
      formula: `${componentsSubtotal.toFixed(2)} ÷ (1 − ${input.nominalRate.toFixed(6)}%)`,
      result: integralBase,
      format: "currency",
    });
  }
  if (input.reductionMode === "effective_burden") {
    memory.push({
      label: "Percentual tributável da base",
      formula: `${(input.effectiveBurden ?? 0).toFixed(6)} ÷ ${input.nominalRate.toFixed(6)} × 100`,
      result: roundPercent(taxablePercentage),
      format: "percentage",
    });
  }
  memory.push(
    {
      label: "Base reduzida",
      formula: `${integralBase.toFixed(2)} × ${taxablePercentage.toFixed(6)}%`,
      result: reducedBase,
      format: "currency",
    },
    {
      label: "Valor do ICMS",
      formula: `${reducedBase.toFixed(2)} × ${input.nominalRate.toFixed(6)}%`,
      result: icmsValue,
      format: "currency",
    },
    {
      label: "Carga tributária efetiva",
      formula: `${icmsValue.toFixed(2)} ÷ ${integralBase.toFixed(2)} × 100`,
      result: effectiveBurden,
      format: "percentage",
    },
  );

  return {
    origin: input.origin,
    originDescription: getOrigin(input.origin).description,
    methodology: usesImportComposition
      ? method === "gross_up" ? "Composição detalhada da importação — cálculo por dentro" : "Composição detalhada da importação"
      : "Valor da operação — metodologia padrão",
    includedComponents,
    componentsSubtotal: roundMoney(componentsSubtotal),
    integralBase,
    taxablePercentage: roundPercent(taxablePercentage),
    reductionPercentage,
    reductionValue,
    reducedBase,
    nominalRate: roundPercent(input.nominalRate),
    icmsValue,
    effectiveBurden,
    memory,
  };
}

export function compareIcmsScenarios(scenarioA: IcmsReductionResult, scenarioB: IcmsReductionResult) {
  return [scenarioA, scenarioB];
}