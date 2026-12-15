import * as XLSX from "xlsx";

export const TOMADOR_IMPORT_HEADERS = [
  "Nome/Razão Social",
  "CPF/CNPJ",
  "CEP",
  "Logradouro",
  "Número",
  "Bairro",
  "Município",
  "UF",
  "E-mail",
  "Telefone",
  "Descrição do Serviço Padrão",
  "Valor do Serviço Padrão",
  "CNAE do Serviço",
  "SubCNAE do Serviço",
  "Quantidade de Serviços",
  "Tipo de Tributação",
  "Tipo de Recolhimento",
  "Observações",
  // Novos campos de tributação
  "Prestador Simples Nacional",
  "Regime Tributário Prestador",
  "Tomador Localizado",
  "País Prestação",
  "Município Prestação",
  "UF Prestação",
  "Possui Redução Base",
  "Tipo Redução",
  "Valor Redução",
  "Código Tributação Federal",
  "Retenção PIS/COFINS/CSLL",
  "Alíquota PIS",
  "Alíquota COFINS",
  "Alíquota CSLL",
  "ISSQN Suspenso",
  "ISSQN Retido Tomador",
  "Benefício Municipal",
  "Alíquota ISS",
];

export interface TomadorImportRow {
  nome: string;
  cpf_cnpj: string;
  endereco_cep?: string;
  endereco_rua?: string;
  endereco_numero?: string;
  endereco_bairro?: string;
  endereco_cidade?: string;
  endereco_uf?: string;
  email?: string;
  telefone?: string;
  descricao_servico_padrao?: string;
  valor_servico_padrao?: number;
  cnae_servico?: string;
  sub_cnae_servico?: string;
  quantidade_servicos?: number;
  tipo_tributacao?: string;
  tipo_recolhimento?: string;
  observacoes?: string;
  // Novos campos
  prestador_simples_nacional?: boolean;
  prestador_regime_tributario?: string;
  tomador_localizado?: string;
  local_prestacao_pais?: string;
  local_prestacao_municipio?: string;
  local_prestacao_uf?: string;
  possui_reducao_base?: boolean;
  reducao_tipo?: string;
  reducao_valor?: number;
  tributacao_federal_codigo?: string;
  retencao_pis_cofins_csll?: string;
  aliquota_pis?: number;
  aliquota_cofins?: number;
  aliquota_csll?: number;
  issqn_suspenso?: boolean;
  issqn_retido_tomador?: boolean;
  issqn_beneficio_municipal?: boolean;
  aliquota_iss?: number;
}

export interface TomadorValidationError {
  row: number;
  field: string;
  message: string;
}

const UF_VALIDAS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
  "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
  "RS", "RO", "RR", "SC", "SP", "SE", "TO"
];

const TIPOS_TRIBUTACAO_VALIDOS = ["tributavel", "isento"];
const TIPOS_RECOLHIMENTO_VALIDOS = ["proprio", "retido"];
const REGIMES_TRIBUTARIOS_VALIDOS = ["simples_nacional", "lucro_presumido", "lucro_real"];
const CODIGOS_TRIBUTACAO_FEDERAL = ["00", "01", "02", "03", "04", "08", "09"];

const parseBoolean = (value: any): boolean | undefined => {
  if (value === undefined || value === null || value === "") return undefined;
  const strValue = String(value).toLowerCase().trim();
  if (["sim", "s", "true", "1", "yes", "y"].includes(strValue)) return true;
  if (["não", "nao", "n", "false", "0", "no"].includes(strValue)) return false;
  return undefined;
};

export function validateTomadorRow(
  row: Record<string, any>,
  rowIndex: number
): TomadorValidationError[] {
  const errors: TomadorValidationError[] = [];

  const nome = row["Nome/Razão Social"]?.toString().trim();
  if (!nome || nome.length < 2) {
    errors.push({
      row: rowIndex,
      field: "Nome/Razão Social",
      message: "Nome é obrigatório (mínimo 2 caracteres)",
    });
  }

  const cpfCnpj = row["CPF/CNPJ"]?.toString().trim();
  if (!cpfCnpj || cpfCnpj.length < 11) {
    errors.push({
      row: rowIndex,
      field: "CPF/CNPJ",
      message: "CPF/CNPJ é obrigatório (mínimo 11 caracteres)",
    });
  }

  const email = row["E-mail"]?.toString().trim();
  if (email && !email.includes("@")) {
    errors.push({
      row: rowIndex,
      field: "E-mail",
      message: "E-mail inválido",
    });
  }

  const uf = row["UF"]?.toString().trim().toUpperCase();
  if (uf && !UF_VALIDAS.includes(uf)) {
    errors.push({
      row: rowIndex,
      field: "UF",
      message: "UF inválida (use sigla de 2 letras)",
    });
  }

  const valor = row["Valor do Serviço Padrão"];
  if (valor) {
    const valorNum = parseFloat(String(valor).replace(",", "."));
    if (isNaN(valorNum) || valorNum < 0) {
      errors.push({
        row: rowIndex,
        field: "Valor do Serviço Padrão",
        message: "Valor inválido (deve ser um número positivo)",
      });
    }
  }

  const quantidade = row["Quantidade de Serviços"];
  if (quantidade) {
    const qtdNum = parseInt(String(quantidade), 10);
    if (isNaN(qtdNum) || qtdNum < 0) {
      errors.push({
        row: rowIndex,
        field: "Quantidade de Serviços",
        message: "Quantidade inválida (deve ser um número inteiro positivo)",
      });
    }
  }

  const tipoTrib = row["Tipo de Tributação"]?.toString().trim().toLowerCase();
  if (tipoTrib && !TIPOS_TRIBUTACAO_VALIDOS.includes(tipoTrib)) {
    errors.push({
      row: rowIndex,
      field: "Tipo de Tributação",
      message: "Tipo de tributação inválido (use: Tributável ou Isento)",
    });
  }

  const tipoRec = row["Tipo de Recolhimento"]?.toString().trim().toLowerCase();
  if (tipoRec && !TIPOS_RECOLHIMENTO_VALIDOS.includes(tipoRec)) {
    errors.push({
      row: rowIndex,
      field: "Tipo de Recolhimento",
      message: "Tipo de recolhimento inválido (use: Próprio ou Retido)",
    });
  }

  // Validação dos novos campos
  const regimeTrib = row["Regime Tributário Prestador"]?.toString().trim().toLowerCase();
  if (regimeTrib && !REGIMES_TRIBUTARIOS_VALIDOS.includes(regimeTrib.replace(" ", "_"))) {
    errors.push({
      row: rowIndex,
      field: "Regime Tributário Prestador",
      message: "Regime inválido (use: Simples Nacional, Lucro Presumido ou Lucro Real)",
    });
  }

  const codTribFed = row["Código Tributação Federal"]?.toString().trim();
  if (codTribFed && !CODIGOS_TRIBUTACAO_FEDERAL.includes(codTribFed)) {
    errors.push({
      row: rowIndex,
      field: "Código Tributação Federal",
      message: "Código inválido (use: 00, 01, 02, 03, 04, 08 ou 09)",
    });
  }

  // Validar alíquotas (não negativas)
  const aliquotas = [
    { field: "Alíquota PIS", value: row["Alíquota PIS"] },
    { field: "Alíquota COFINS", value: row["Alíquota COFINS"] },
    { field: "Alíquota CSLL", value: row["Alíquota CSLL"] },
    { field: "Alíquota ISS", value: row["Alíquota ISS"] },
    { field: "Valor Redução", value: row["Valor Redução"] },
  ];

  aliquotas.forEach(({ field, value }) => {
    if (value) {
      const num = parseFloat(String(value).replace(",", "."));
      if (isNaN(num) || num < 0) {
        errors.push({
          row: rowIndex,
          field,
          message: `${field} deve ser um número positivo`,
        });
      }
    }
  });

  return errors;
}

export function parseTomadorRow(row: Record<string, any>): TomadorImportRow {
  const parseNumeric = (value: any): number | undefined => {
    if (!value) return undefined;
    const num = parseFloat(String(value).replace(",", "."));
    return isNaN(num) ? undefined : num;
  };

  const parseInteger = (value: any): number | undefined => {
    if (!value) return undefined;
    const num = parseInt(String(value), 10);
    return isNaN(num) ? undefined : num;
  };

  const tipoTrib = row["Tipo de Tributação"]?.toString().trim().toLowerCase();
  const tipoRec = row["Tipo de Recolhimento"]?.toString().trim().toLowerCase();
  
  const regimeTrib = row["Regime Tributário Prestador"]?.toString().trim().toLowerCase().replace(" ", "_");
  const tomadorLoc = row["Tomador Localizado"]?.toString().trim().toLowerCase();
  const reducaoTipo = row["Tipo Redução"]?.toString().trim().toLowerCase().replace(" ", "_");
  const retencao = row["Retenção PIS/COFINS/CSLL"]?.toString().trim().toLowerCase().replace(" ", "_");

  return {
    nome: row["Nome/Razão Social"]?.toString().trim() || "",
    cpf_cnpj: row["CPF/CNPJ"]?.toString().trim() || "",
    endereco_cep: row["CEP"]?.toString().trim() || undefined,
    endereco_rua: row["Logradouro"]?.toString().trim() || undefined,
    endereco_numero: row["Número"]?.toString().trim() || undefined,
    endereco_bairro: row["Bairro"]?.toString().trim() || undefined,
    endereco_cidade: row["Município"]?.toString().trim() || undefined,
    endereco_uf: row["UF"]?.toString().trim().toUpperCase() || undefined,
    email: row["E-mail"]?.toString().trim() || undefined,
    telefone: row["Telefone"]?.toString().trim() || undefined,
    descricao_servico_padrao: row["Descrição do Serviço Padrão"]?.toString().trim() || undefined,
    valor_servico_padrao: parseNumeric(row["Valor do Serviço Padrão"]),
    cnae_servico: row["CNAE do Serviço"]?.toString().trim() || undefined,
    sub_cnae_servico: row["SubCNAE do Serviço"]?.toString().trim() || undefined,
    quantidade_servicos: parseInteger(row["Quantidade de Serviços"]),
    tipo_tributacao: tipoTrib || undefined,
    tipo_recolhimento: tipoRec || undefined,
    observacoes: row["Observações"]?.toString().trim() || undefined,
    // Novos campos
    prestador_simples_nacional: parseBoolean(row["Prestador Simples Nacional"]),
    prestador_regime_tributario: regimeTrib || undefined,
    tomador_localizado: tomadorLoc === "exterior" ? "exterior" : (tomadorLoc ? "brasil" : undefined),
    local_prestacao_pais: row["País Prestação"]?.toString().trim() || undefined,
    local_prestacao_municipio: row["Município Prestação"]?.toString().trim() || undefined,
    local_prestacao_uf: row["UF Prestação"]?.toString().trim().toUpperCase() || undefined,
    possui_reducao_base: parseBoolean(row["Possui Redução Base"]),
    reducao_tipo: reducaoTipo || undefined,
    reducao_valor: parseNumeric(row["Valor Redução"]),
    tributacao_federal_codigo: row["Código Tributação Federal"]?.toString().trim() || undefined,
    retencao_pis_cofins_csll: retencao || undefined,
    aliquota_pis: parseNumeric(row["Alíquota PIS"]),
    aliquota_cofins: parseNumeric(row["Alíquota COFINS"]),
    aliquota_csll: parseNumeric(row["Alíquota CSLL"]),
    issqn_suspenso: parseBoolean(row["ISSQN Suspenso"]),
    issqn_retido_tomador: parseBoolean(row["ISSQN Retido Tomador"]),
    issqn_beneficio_municipal: parseBoolean(row["Benefício Municipal"]),
    aliquota_iss: parseNumeric(row["Alíquota ISS"]),
  };
}

// Interface para dados do tomador vindos do banco
export interface TomadorExportData {
  id: string;
  nome: string;
  cpf_cnpj: string;
  endereco_cep?: string | null;
  endereco_rua?: string | null;
  endereco_numero?: string | null;
  endereco_bairro?: string | null;
  endereco_cidade?: string | null;
  endereco_uf?: string | null;
  email?: string | null;
  telefone?: string | null;
  descricao_servico_padrao?: string | null;
  valor_servico_padrao?: number | null;
  cnae_servico?: string | null;
  sub_cnae_servico?: string | null;
  quantidade_servicos?: number | null;
  tipo_tributacao?: string | null;
  tipo_recolhimento?: string | null;
  observacoes?: string | null;
  prestador_simples_nacional?: boolean | null;
  prestador_regime_tributario?: string | null;
  tomador_localizado?: string | null;
  local_prestacao_pais?: string | null;
  local_prestacao_municipio?: string | null;
  local_prestacao_uf?: string | null;
  possui_reducao_base?: boolean | null;
  reducao_tipo?: string | null;
  reducao_valor?: number | null;
  tributacao_federal_codigo?: string | null;
  retencao_pis_cofins_csll?: string | null;
  aliquota_pis?: number | null;
  aliquota_cofins?: number | null;
  aliquota_csll?: number | null;
  issqn_suspenso?: boolean | null;
  issqn_retido_tomador?: boolean | null;
  issqn_beneficio_municipal?: boolean | null;
  aliquota_iss?: number | null;
}

const formatBoolean = (value: boolean | null | undefined): string => {
  if (value === true) return "Sim";
  if (value === false) return "Não";
  return "";
};

const formatNumber = (value: number | null | undefined): string => {
  if (value === null || value === undefined) return "";
  return value.toString().replace(".", ",");
};

export function exportTomadoresToXLSX(tomadores: TomadorExportData[], companyName: string): void {
  const wb = XLSX.utils.book_new();

  // Converter tomadores para formato de planilha
  const dataRows = tomadores.map((t) => [
    t.nome || "",
    t.cpf_cnpj || "",
    t.endereco_cep || "",
    t.endereco_rua || "",
    t.endereco_numero || "",
    t.endereco_bairro || "",
    t.endereco_cidade || "",
    t.endereco_uf || "",
    t.email || "",
    t.telefone || "",
    t.descricao_servico_padrao || "",
    formatNumber(t.valor_servico_padrao),
    t.cnae_servico || "",
    t.sub_cnae_servico || "",
    t.quantidade_servicos?.toString() || "",
    t.tipo_tributacao || "",
    t.tipo_recolhimento || "",
    t.observacoes || "",
    formatBoolean(t.prestador_simples_nacional),
    t.prestador_regime_tributario || "",
    t.tomador_localizado || "",
    t.local_prestacao_pais || "",
    t.local_prestacao_municipio || "",
    t.local_prestacao_uf || "",
    formatBoolean(t.possui_reducao_base),
    t.reducao_tipo || "",
    formatNumber(t.reducao_valor),
    t.tributacao_federal_codigo || "",
    t.retencao_pis_cofins_csll || "",
    formatNumber(t.aliquota_pis),
    formatNumber(t.aliquota_cofins),
    formatNumber(t.aliquota_csll),
    formatBoolean(t.issqn_suspenso),
    formatBoolean(t.issqn_retido_tomador),
    formatBoolean(t.issqn_beneficio_municipal),
    formatNumber(t.aliquota_iss),
  ]);

  const allData = [TOMADOR_IMPORT_HEADERS, ...dataRows];

  const worksheet = XLSX.utils.aoa_to_sheet(allData);

  // Definir largura das colunas
  worksheet["!cols"] = [
    { wch: 35 }, // Nome/Razão Social
    { wch: 20 }, // CPF/CNPJ
    { wch: 12 }, // CEP
    { wch: 30 }, // Logradouro
    { wch: 10 }, // Número
    { wch: 20 }, // Bairro
    { wch: 20 }, // Município
    { wch: 6 },  // UF
    { wch: 30 }, // E-mail
    { wch: 18 }, // Telefone
    { wch: 40 }, // Descrição do Serviço
    { wch: 18 }, // Valor
    { wch: 15 }, // CNAE
    { wch: 15 }, // SubCNAE
    { wch: 12 }, // Quantidade
    { wch: 18 }, // Tipo Tributação
    { wch: 18 }, // Tipo Recolhimento
    { wch: 30 }, // Observações
    { wch: 18 }, // Prestador Simples Nacional
    { wch: 22 }, // Regime Tributário Prestador
    { wch: 18 }, // Tomador Localizado
    { wch: 15 }, // País Prestação
    { wch: 20 }, // Município Prestação
    { wch: 12 }, // UF Prestação
    { wch: 18 }, // Possui Redução Base
    { wch: 15 }, // Tipo Redução
    { wch: 15 }, // Valor Redução
    { wch: 22 }, // Código Tributação Federal
    { wch: 22 }, // Retenção PIS/COFINS/CSLL
    { wch: 12 }, // Alíquota PIS
    { wch: 15 }, // Alíquota COFINS
    { wch: 12 }, // Alíquota CSLL
    { wch: 15 }, // ISSQN Suspenso
    { wch: 18 }, // ISSQN Retido Tomador
    { wch: 18 }, // Benefício Municipal
    { wch: 12 }, // Alíquota ISS
  ];

  XLSX.utils.book_append_sheet(wb, worksheet, "Tomadores");

  // Aba de instruções
  const instructionsData = [
    ["INSTRUÇÕES PARA IMPORTAÇÃO DE TOMADORES"],
    [""],
    ["1. Preencha os dados na aba 'Tomadores'"],
    ["2. Campos obrigatórios: Nome/Razão Social, CPF/CNPJ"],
    ["3. Mantenha os cabeçalhos na primeira linha"],
    ["4. Para adicionar novos, insira novas linhas"],
    ["5. CPF/CNPJ duplicados serão ignorados na importação"],
    [""],
    ["CAMPOS BÁSICOS:"],
    ["- Nome/Razão Social: Nome completo ou razão social do cliente"],
    ["- CPF/CNPJ: Documento do cliente (com ou sem formatação)"],
    ["- CEP: Código postal (ex: 01310-100)"],
    ["- Logradouro: Rua, avenida, etc."],
    ["- Número: Número do endereço"],
    ["- Bairro: Bairro"],
    ["- Município: Cidade"],
    ["- UF: Sigla do estado (ex: SP, RJ, MG)"],
    ["- E-mail: E-mail de contato"],
    ["- Telefone: Telefone de contato"],
    ["- Descrição do Serviço Padrão: Descrição do serviço que geralmente é prestado"],
    ["- Valor do Serviço Padrão: Valor padrão cobrado (use vírgula ou ponto)"],
    ["- CNAE do Serviço: Código CNAE do serviço (ex: 6201-5/00)"],
    ["- SubCNAE do Serviço: Código SubCNAE, se aplicável"],
    ["- Quantidade de Serviços: Número de serviços (inteiro)"],
    ["- Tipo de Tributação: 'Tributável' ou 'Isento'"],
    ["- Tipo de Recolhimento: 'Próprio' ou 'Retido'"],
    ["- Observações: Anotações adicionais"],
    [""],
    ["CAMPOS DE TRIBUTAÇÃO (opcionais):"],
    ["- Prestador Simples Nacional: 'Sim' ou 'Não' (se Sim, tributação federal = Nenhum)"],
    ["- Regime Tributário Prestador: 'Simples Nacional', 'Lucro Presumido' ou 'Lucro Real'"],
    ["- Tomador Localizado: 'Brasil' ou 'Exterior'"],
    ["- País Prestação: País onde o serviço é prestado (ex: Brasil, EUA)"],
    ["- Município Prestação: Cidade onde o serviço é prestado (obrigatório se Brasil)"],
    ["- UF Prestação: Sigla do estado (obrigatório se Brasil)"],
    ["- Possui Redução Base: 'Sim' ou 'Não'"],
    ["- Tipo Redução: 'Percentual' ou 'Valor Monetário'"],
    ["- Valor Redução: Valor ou percentual da redução"],
    ["- Código Tributação Federal: 00, 01, 02, 03, 04, 08 ou 09"],
    ["  - 00: Nenhum | 01: Alíquota Básica | 02: Alíquota Diferenciada"],
    ["  - 03: Alíquota por Unidade | 04: Monofásica | 08: Sem Incidência | 09: Suspensão"],
    ["- Retenção PIS/COFINS/CSLL: 'Retido' ou 'Não Retido' (obrigatório se código = 01)"],
    ["- Alíquota PIS: Percentual (até 4 casas decimais)"],
    ["- Alíquota COFINS: Percentual (até 4 casas decimais)"],
    ["- Alíquota CSLL: Percentual (até 4 casas decimais)"],
    ["- ISSQN Suspenso: 'Sim' ou 'Não'"],
    ["- ISSQN Retido Tomador: 'Sim' ou 'Não'"],
    ["- Benefício Municipal: 'Sim' ou 'Não'"],
    ["- Alíquota ISS: Percentual (até 4 casas decimais)"],
    [""],
    ["DICAS:"],
    ["- Revise os dados antes de importar"],
    ["- CPF/CNPJ duplicados serão ignorados"],
    ["- Valores podem usar vírgula ou ponto (1000,00 ou 1000.00)"],
    ["- UF deve ser a sigla de 2 letras do estado"],
    ["- Campos booleanos aceitam: Sim/Não, S/N, True/False, 1/0"],
    ["- Se Prestador = Simples Nacional, código tributação federal será automaticamente 00"],
  ];

  const instructionsSheet = XLSX.utils.aoa_to_sheet(instructionsData);
  instructionsSheet["!cols"] = [{ wch: 80 }];
  XLSX.utils.book_append_sheet(wb, instructionsSheet, "Instruções");

  // Nome do arquivo com nome da empresa
  const safeCompanyName = companyName.replace(/[^a-zA-Z0-9]/g, "_").substring(0, 30);
  const date = new Date().toISOString().split("T")[0];
  XLSX.writeFile(wb, `tomadores_${safeCompanyName}_${date}.xlsx`);
}

// Mantém a função antiga para compatibilidade (gera template vazio)
export function generateTomadorTemplateXLSX(): void {
  exportTomadoresToXLSX([], "modelo");
}

export async function parseTomadoresFromFile(
  file: File
): Promise<{ data: Record<string, any>[]; errors: TomadorValidationError[] }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        const workbook = XLSX.read(data, { type: "binary" });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json(worksheet);

        const allErrors: TomadorValidationError[] = [];

        jsonData.forEach((row: any, index: number) => {
          const rowErrors = validateTomadorRow(row, index + 2); // +2 para conta header e 0-index
          allErrors.push(...rowErrors);
        });

        resolve({ data: jsonData as Record<string, any>[], errors: allErrors });
      } catch (error) {
        reject(error);
      }
    };

    reader.onerror = () => reject(new Error("Erro ao ler arquivo"));
    reader.readAsBinaryString(file);
  });
}
