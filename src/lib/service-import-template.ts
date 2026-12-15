import * as XLSX from "xlsx";
import type { ServiceCatalogItem } from "@/hooks/useServiceInvoices";
import { SERVICE_MODULES, SERVICE_UNITS, TAXATION_TYPES, TAX_LOCATIONS } from "@/hooks/useServiceInvoices";

export type ServiceImportMode = "client" | "accounting";

export interface ServiceImportScenario {
  id: string;
  nome: string;
}

export interface ParsedServiceImportRow {
  line: number;
  name: string;
  code: string;
  category: string;
  unit: string;
  defaultPrice: number;
  action: "create" | "update";
  existingId: string | null;
  payload: Record<string, unknown>;
  errors: string[];
}

const OPERATIONAL_HEADERS = [
  "nome", "codigo_interno", "categoria", "unidade", "preco", "duracao_minutos",
  "descricao", "modulos", "adicional", "ativo",
];

const FISCAL_HEADERS = [
  "emite_nfse", "lc_116", "codigo_municipal", "codigo_tributacao_nacional", "cnae", "nbs",
  "tipo_tributacao", "local_iss", "aliquota_iss", "aliquota_ir", "aliquota_pis",
  "aliquota_cofins", "aliquota_csll", "aliquota_inss", "reter_iss", "reter_ir",
  "reter_pis", "reter_cofins", "reter_csll", "reter_inss", "cenario_fiscal",
];

const normalize = (value: unknown) => String(value ?? "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .trim()
  .toLowerCase();

const canonicalHeader = (value: unknown) => normalize(value).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

const toNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  let text = String(value).replace(/[R$%\s]/g, "");
  if (text.includes(",") && text.includes(".")) text = text.replace(/\./g, "").replace(",", ".");
  else if (text.includes(",")) text = text.replace(",", ".");
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
};

const toBoolean = (value: unknown): boolean | null => {
  const text = normalize(value);
  if (!text) return null;
  if (["sim", "s", "1", "true", "ativo"].includes(text)) return true;
  if (["nao", "n", "0", "false", "inativo"].includes(text)) return false;
  return null;
};

const resolveOption = (value: unknown, options: readonly { value: string; label: string }[]) => {
  const text = normalize(value);
  if (!text) return "";
  return options.find((option) => normalize(option.value) === text || normalize(option.label) === text)?.value ?? "";
};

export function downloadServiceImportTemplate(mode: ServiceImportMode, scenarios: ServiceImportScenario[]): void {
  const headers = mode === "client" ? OPERATIONAL_HEADERS : [...OPERATIONAL_HEADERS, ...FISCAL_HEADERS];
  const example: Record<string, string | number> = {
    nome: "Consultoria mensal", codigo_interno: "SERV-001", categoria: "Consultoria", unidade: "UN",
    preco: 350, duracao_minutos: 60, descricao: "Consultoria e acompanhamento mensal",
    modulos: "financeiro, cliente", adicional: "não", ativo: "sim", emite_nfse: "sim", lc_116: "17.01",
    codigo_municipal: "001", codigo_tributacao_nacional: "170101", cnae: "6204000", nbs: "",
    tipo_tributacao: "taxationInMunicipality", local_iss: "companyMunicipality", aliquota_iss: 5,
    aliquota_ir: 0, aliquota_pis: 0, aliquota_cofins: 0, aliquota_csll: 0, aliquota_inss: 0,
    reter_iss: "nao", reter_ir: "nao", reter_pis: "nao", reter_cofins: "nao",
    reter_csll: "nao", reter_inss: "nao", cenario_fiscal: "",
  };
  const ws = XLSX.utils.json_to_sheet([Object.fromEntries(headers.map((header) => [header, example[header] ?? ""]))], { header: headers });
  ws["!cols"] = headers.map((header) => ({ wch: Math.max(15, Math.min(34, header.length + 3)) }));

  const lists = [
    ["Unidades", "Módulos", "Tipo de tributação", "Local do ISS", "Cenários fiscais"],
    ...Array.from({ length: Math.max(SERVICE_UNITS.length, SERVICE_MODULES.length, TAXATION_TYPES.length, TAX_LOCATIONS.length, scenarios.length, 1) }, (_, index) => [
      SERVICE_UNITS[index]?.value ?? "",
      SERVICE_MODULES[index]?.value ?? "",
      TAXATION_TYPES[index]?.value ?? "",
      TAX_LOCATIONS[index]?.value ?? "",
      scenarios[index]?.nome ?? "",
    ]),
  ];
  const wsLists = XLSX.utils.aoa_to_sheet(lists);
  wsLists["!cols"] = [{ wch: 20 }, { wch: 24 }, { wch: 38 }, { wch: 38 }, { wch: 40 }];

  const instructions = XLSX.utils.aoa_to_sheet([
    ["INSTRUÇÕES — IMPORTAÇÃO DE SERVIÇOS"], [""],
    ["O nome é obrigatório. Preço e duração devem ser números positivos."],
    ["Use vírgula para separar módulos, conforme a aba Listas."],
    ["Use sim ou não nos campos de status e retenção."],
    ["O sistema atualiza primeiro pelo código interno; sem código, compara o nome."],
    ["Ao atualizar, células vazias preservam o dado que já está cadastrado."],
    [mode === "client"
      ? "Os dados fiscais são protegidos e continuam sob responsabilidade da contabilidade."
      : "Cód. tributação nacional deve ter 6 dígitos quando informado. Alíquotas são percentuais."],
  ]);
  instructions["!cols"] = [{ wch: 110 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, ws, "Serviços");
  XLSX.utils.book_append_sheet(workbook, wsLists, "Listas");
  XLSX.utils.book_append_sheet(workbook, instructions, "Instruções");
  XLSX.writeFile(workbook, "modelo_importacao_servicos.xlsx");
}

export async function parseServiceImportFile(
  file: File,
  mode: ServiceImportMode,
  existingServices: ServiceCatalogItem[],
  scenarios: ServiceImportScenario[],
): Promise<ParsedServiceImportRow[]> {
  const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) throw new Error("A planilha não possui abas.");
  const worksheet = workbook.Sheets[firstSheetName];
  if (!worksheet) throw new Error("Não foi possível ler a primeira aba.");
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, { header: 1, defval: "", blankrows: false });
  const headerRow = matrix[0] ?? [];
  const headers = headerRow.map(canonicalHeader);
  if (!headers.includes("nome")) throw new Error("A coluna obrigatória ‘nome’ não foi encontrada.");

  const byCode = new Map(existingServices.filter((item) => item.code).map((item) => [normalize(item.code), item]));
  const byName = new Map(existingServices.map((item) => [normalize(item.name), item]));
  const unitValues = new Set(SERVICE_UNITS.map((item) => item.value));
  const moduleValues = new Set(SERVICE_MODULES.map((item) => item.value));

  return matrix.slice(1).map((cells, index) => {
    const raw = Object.fromEntries(headers.map((header, cellIndex) => [header, cells[cellIndex]]));
    const name = String(raw.nome ?? "").trim();
    const code = String(raw.codigo_interno ?? "").trim();
    const existing = (code ? byCode.get(normalize(code)) : undefined) ?? (name ? byName.get(normalize(name)) : undefined);
    const errors: string[] = [];
    if (!name) errors.push("Nome não informado");

    const unitRaw = String(raw.unidade ?? "").trim().toUpperCase();
    if (unitRaw && !unitValues.has(unitRaw as never)) errors.push(`Unidade inválida: ${unitRaw}`);
    const price = toNumber(raw.preco);
    if (String(raw.preco ?? "").trim() && (price === null || price < 0)) errors.push("Preço inválido");
    const duration = toNumber(raw.duracao_minutos);
    if (String(raw.duracao_minutos ?? "").trim() && (duration === null || duration < 0 || !Number.isInteger(duration))) errors.push("Duração inválida");

    const moduleParts = String(raw.modulos ?? "").split(/[,;|]/).map((part) => normalize(part)).filter(Boolean);
    const modules = moduleParts.map((part) => SERVICE_MODULES.find((item) => normalize(item.value) === part || normalize(item.label) === part)?.value ?? part);
    const invalidModules = modules.filter((module) => !moduleValues.has(module as never));
    if (invalidModules.length) errors.push(`Módulo(s) inválido(s): ${invalidModules.join(", ")}`);

    const active = toBoolean(raw.ativo);
    if (String(raw.ativo ?? "").trim() && active === null) errors.push("Status ativo deve ser sim ou não");
    const isAddon = toBoolean(raw.adicional);
    if (String(raw.adicional ?? "").trim() && isAddon === null) errors.push("Adicional deve ser sim ou não");

    const payload: Record<string, unknown> = {};
    const setText = (key: string, value: unknown) => { if (String(value ?? "").trim()) payload[key] = String(value).trim(); };
    setText("name", raw.nome);
    setText("code", raw.codigo_interno);
    setText("category", raw.categoria);
    setText("default_description", raw.descricao);
    if (unitRaw) payload.unit = unitRaw;
    if (price !== null) { payload.default_price = price; payload.suggested_amount = price; }
    if (duration !== null) payload.estimated_minutes = duration;
    if (modules.length && invalidModules.length === 0) payload.modules = modules;
    if (isAddon !== null) payload.is_addon = isAddon;
    if (active !== null) payload.active = active;

    if (mode === "accounting") {
      const emitsNfse = toBoolean(raw.emite_nfse);
      if (String(raw.emite_nfse ?? "").trim() && emitsNfse === null) errors.push("Emite NFS-e deve ser sim ou não");
      if (emitsNfse !== null) payload.emits_nfse = emitsNfse;
      setText("federal_service_code", raw.lc_116);
      setText("city_service_code", raw.codigo_municipal);
      setText("national_taxation_code", raw.codigo_tributacao_nacional);
      setText("cnae_code", raw.cnae);
      setText("nbs_code", raw.nbs);
      const nationalCode = String(raw.codigo_tributacao_nacional ?? "").trim();
      if (nationalCode && !/^\d{6}$/.test(nationalCode)) errors.push("Código de tributação nacional deve ter 6 dígitos");

      const taxation = resolveOption(raw.tipo_tributacao, TAXATION_TYPES);
      if (String(raw.tipo_tributacao ?? "").trim() && !taxation) errors.push("Tipo de tributação inválido");
      if (taxation) payload.taxation_type = taxation;
      const location = resolveOption(raw.local_iss, TAX_LOCATIONS);
      if (String(raw.local_iss ?? "").trim() && !location) errors.push("Local do ISS inválido");
      if (location) payload.tax_location = location;

      const rates: [string, string][] = [
        ["aliquota_iss", "iss_rate"], ["aliquota_ir", "ir_rate"], ["aliquota_pis", "pis_rate"],
        ["aliquota_cofins", "cofins_rate"], ["aliquota_csll", "csll_rate"], ["aliquota_inss", "inss_rate"],
      ];
      rates.forEach(([column, key]) => {
        const value = toNumber(raw[column]);
        if (String(raw[column] ?? "").trim() && (value === null || value < 0 || value > 100)) errors.push(`${column} inválida`);
        else if (value !== null) payload[key] = value;
      });
      ["iss", "ir", "pis", "cofins", "csll", "inss"].forEach((tax) => {
        const value = toBoolean(raw[`reter_${tax}`]);
        if (String(raw[`reter_${tax}`] ?? "").trim() && value === null) errors.push(`Reter ${tax.toUpperCase()} deve ser sim ou não`);
        else if (value !== null) payload[`${tax}_withheld`] = value;
      });
      const scenarioText = normalize(raw.cenario_fiscal);
      if (scenarioText) {
        const scenario = scenarios.find((item) => normalize(item.id) === scenarioText || normalize(item.nome) === scenarioText);
        if (!scenario) errors.push("Cenário fiscal não encontrado");
        else payload.service_fiscal_scenario_id = scenario.id;
      }
    }

    if (!existing) {
      payload.unit ??= "UN";
      payload.default_price ??= 0;
      payload.suggested_amount ??= payload.default_price;
      payload.modules ??= ["financeiro"];
      payload.active ??= true;
      payload.is_addon ??= false;
      payload.emits_nfse ??= true;
    }

    return {
      line: index + 2,
      name,
      code,
      category: String(raw.categoria ?? "").trim(),
      unit: unitRaw || String(existing?.unit ?? "UN"),
      defaultPrice: price ?? Number(existing?.default_price ?? 0),
      action: existing ? "update" as const : "create" as const,
      existingId: existing?.id ?? null,
      payload,
      errors,
    };
  }).filter((row) => row.name || row.code || Object.keys(row.payload).length > 0);
}