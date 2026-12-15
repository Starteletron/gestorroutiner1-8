// Template de importação de funcionários do Sistema Domínio (Ficha de Empregado)
import * as XLSX from "xlsx";
import { validateCPF } from "./employee-import-template";

// Cabeçalhos esperados do layout Domínio (Ficha de Empregado)
export const DOMINIO_IMPORT_HEADERS = [
  "Matrícula",
  "Nome do Empregado",
  "CPF",
  "RG",
  "Órgão Emissor RG",
  "UF RG",
  "Data Nascimento",
  "Sexo",
  "Estado Civil",
  "Nome do Pai",
  "Nome da Mãe",
  "Nacionalidade",
  "Naturalidade",
  "CTPS Número",
  "CTPS Série",
  "CTPS UF",
  "PIS/PASEP",
  "Título Eleitor",
  "Zona",
  "Seção",
  "Cert. Reservista",
  "Categoria Reservista",
  "Endereço",
  "Número",
  "Complemento",
  "Bairro",
  "Cidade",
  "UF",
  "CEP",
  "Data Admissão",
  "Cargo/Função",
  "CBO",
  "Departamento",
  "Salário",
  "Banco",
  "Agência",
  "Conta",
  "Tipo Conta",
];

export interface DominioEmployeeImportRow {
  matricula?: string;
  nome: string;
  cpf: string;
  rg?: string;
  rg_orgao_emissor?: string;
  rg_uf?: string;
  data_nascimento?: string;
  sexo?: string;
  estado_civil?: string;
  nome_pai?: string;
  nome_mae?: string;
  nacionalidade?: string;
  naturalidade?: string;
  grau_instrucao?: string;  // Grau de instrução / escolaridade
  ctps_numero?: string;
  ctps_serie?: string;
  ctps_uf?: string;
  pis_pasep?: string;
  titulo_eleitor?: string;
  titulo_zona?: string;
  titulo_secao?: string;
  reservista?: string;
  reservista_categoria?: string;
  endereco_rua?: string;
  endereco_numero?: string;
  endereco_complemento?: string;
  endereco_bairro?: string;
  endereco_cidade?: string;
  endereco_uf?: string;
  endereco_cep?: string;
  data_admissao?: string;
  cargo?: string;
  cbo?: string;
  departamento?: string;
  salario_base?: string;
  banco_codigo?: string;
  banco_agencia?: string;
  banco_conta?: string;
  banco_tipo_conta?: string;
}

export interface DominioImportValidationError {
  row: number;
  field: string;
  message: string;
}

export interface DominioParseResult {
  rows: DominioEmployeeImportRow[];
  errors: DominioImportValidationError[];
  diagnostics: {
    totalRows: number;
    labelsFound: string[];
    format: "vertical" | "horizontal" | "unknown";
    fieldsExtracted: number;
    blocksFound: number;
  };
}

// Parse date in various formats (including US format from Excel)
// Excel exports dates in M/D/YY format (US style: month/day/year)
export function parseDominioDate(dateStr: string): string | null {
  if (!dateStr) return null;
  
  const trimmed = String(dateStr).trim();
  
  // Try YYYY-MM-DD format (ISO) first - most unambiguous
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return trimmed;
  }
  
  // Try DD/MM/YYYY format (Brazilian full year)
  const brFullMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (brFullMatch) {
    const [, day, month, year] = brFullMatch;
    const dayNum = parseInt(day);
    const monthNum = parseInt(month);
    
    // Validate: if month > 12, values are swapped (actually M/D/YYYY from Excel)
    if (monthNum > 12 && dayNum <= 12) {
      // It's actually M/D/YYYY (US format)
      return `${year}-${day.padStart(2, "0")}-${month.padStart(2, "0")}`;
    }
    
    // Standard DD/MM/YYYY
    if (monthNum <= 12 && dayNum <= 31) {
      return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    }
  }
  
  // Try short date format X/X/YY (could be DD/MM/YY or M/D/YY)
  const shortMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})$/);
  if (shortMatch) {
    const [, first, second, year] = shortMatch;
    const firstNum = parseInt(first);
    const secondNum = parseInt(second);
    const fullYear = parseInt(year) > 50 ? `19${year}` : `20${year}`;
    
    // If second number > 12, it MUST be the day (so first is month) = M/D/YY
    if (secondNum > 12 && firstNum <= 12) {
      return `${fullYear}-${first.padStart(2, "0")}-${second.padStart(2, "0")}`;
    }
    
    // If first number > 12, it MUST be the day (so second is month) = DD/MM/YY
    if (firstNum > 12 && secondNum <= 12) {
      return `${fullYear}-${second.padStart(2, "0")}-${first.padStart(2, "0")}`;
    }
    
    // Both <= 12: ambiguous. Excel from Domínio uses M/D/YY (US format)
    // So we assume M/D/YY for Excel imports
    return `${fullYear}-${first.padStart(2, "0")}-${second.padStart(2, "0")}`;
  }
  
  // Try Excel serial date (number)
  const serialNum = parseFloat(trimmed);
  if (!isNaN(serialNum) && serialNum > 0 && serialNum < 100000) {
    const date = new Date((serialNum - 25569) * 86400 * 1000);
    if (!isNaN(date.getTime())) {
      return date.toISOString().split("T")[0];
    }
  }
  
  return null;
}

// Parse salary/currency in Brazilian format - handles split cells (R$ + value)
export function parseDominioSalary(value: string): number | null {
  if (!value) return null;
  
  const trimmed = String(value).trim();
  
  // Remove R$, spaces, and handle Brazilian/US number format
  let cleaned = trimmed
    .replace(/R\$\s*/gi, "")
    .trim();
  
  // Detect format: 1.700,00 (BR) vs 1,700.00 (US)
  // If has comma followed by 2 digits at end = BR format
  // If has dot followed by 2 digits at end = US format
  
  if (/,\d{2}$/.test(cleaned)) {
    // Brazilian format: 1.700,00
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (/\.\d{2}$/.test(cleaned)) {
    // US format: 1,700.00
    cleaned = cleaned.replace(/,/g, "");
  } else {
    // No decimals, just remove separators
    cleaned = cleaned.replace(/[.,]/g, "");
  }
  
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}

// Normalize sex/gender field
export function normalizeSexo(sexo: string): string | null {
  if (!sexo) return null;
  
  const normalized = String(sexo).trim().toUpperCase();
  
  // O banco usa varchar(1) em employees.sexo
  // Padronizamos para:
  // - M (masculino)
  // - F (feminino)
  if (
    normalized === "M" ||
    normalized === "MASCULINO" ||
    normalized === "MASC" ||
    normalized === "MALE" ||
    normalized === "HOMEM"
  ) {
    return "M";
  }
  if (
    normalized === "F" ||
    normalized === "FEMININO" ||
    normalized === "FEM" ||
    normalized === "FEMALE" ||
    normalized === "MULHER"
  ) {
    return "F";
  }
  
  return null;
}

// Normalize marital status
export function normalizeEstadoCivil(estadoCivil: string): string | null {
  if (!estadoCivil) return null;
  
  const normalized = String(estadoCivil).trim().toLowerCase();
  
  const mapping: Record<string, string> = {
    "solteiro": "solteiro",
    "solteiro(a)": "solteiro",
    "casado": "casado",
    "casado(a)": "casado",
    "divorciado": "divorciado",
    "divorciado(a)": "divorciado",
    "viúvo": "viuvo",
    "viuvo": "viuvo",
    "viúvo(a)": "viuvo",
    "viuvo(a)": "viuvo",
    "separado": "separado",
    "separado(a)": "separado",
    "união estável": "uniao_estavel",
    "uniao estavel": "uniao_estavel",
    "união estavel": "uniao_estavel",
    "uniao_estavel": "uniao_estavel",
  };
  
  return mapping[normalized] || null;
}

// Parse full address string into components
// Example: "Rua PRESIDENCIAL, 1, RESIDENCIAL PARAISO, SAO LUIS, MA, - CEP: 65081-761"
export function parseAddressString(address: string): {
  rua: string;
  numero: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
} {
  const result = { rua: "", numero: "", bairro: "", cidade: "", uf: "", cep: "" };
  
  if (!address) return result;
  
  let str = String(address).trim();
  
  console.log("[parseAddressString] Input:", str);
  
  // Extract CEP first (various formats)
  const cepMatch = str.match(/CEP[:\s]*(\d{5}-?\d{3})/i) || str.match(/(\d{5}-\d{3})(?:\s|$)/);
  if (cepMatch) {
    result.cep = cepMatch[1].replace(/-/g, "");
    str = str.replace(cepMatch[0], "").trim();
  }
  
  // Remove trailing separators and dashes
  str = str.replace(/[,\s-]+$/, "").trim();
  
  // Extract UF (2 capital letters, typically at the end after city)
  const ufMatch = str.match(/,\s*([A-Z]{2})\s*$/);
  if (ufMatch) {
    result.uf = ufMatch[1];
    str = str.replace(ufMatch[0], "").trim();
  }
  
  // Remove any remaining trailing separators
  str = str.replace(/[,\s-]+$/, "").trim();
  
  // Split remaining by comma
  const parts = str.split(",").map(p => p.trim()).filter(p => p && p !== "-" && p.length > 0);
  
  console.log("[parseAddressString] Parts:", parts);
  
  if (parts.length >= 1) {
    result.rua = parts[0];
  }
  if (parts.length >= 2) {
    result.numero = parts[1];
  }
  if (parts.length >= 3) {
    result.bairro = parts[2];
  }
  if (parts.length >= 4) {
    result.cidade = parts[3];
  }
  
  console.log("[parseAddressString] Result:", result);
  
  return result;
}

export function validateDominioImportRow(
  row: DominioEmployeeImportRow,
  index: number
): DominioImportValidationError[] {
  const errors: DominioImportValidationError[] = [];
  const rowNumber = index + 1;

  // Nome validation (required)
  if (!row.nome || row.nome.trim().length < 2) {
    errors.push({ row: rowNumber, field: "nome", message: "Nome é obrigatório" });
  }

  // CPF validation (required)
  if (!row.cpf) {
    errors.push({ row: rowNumber, field: "cpf", message: "CPF é obrigatório" });
  } else if (!validateCPF(row.cpf)) {
    errors.push({ row: rowNumber, field: "cpf", message: "CPF inválido" });
  }

  // Data Nascimento validation (optional but validate format if provided)
  if (row.data_nascimento && !parseDominioDate(row.data_nascimento)) {
    errors.push({ row: rowNumber, field: "data_nascimento", message: "Data de nascimento inválida" });
  }

  // Data Admissão validation (optional but validate format if provided)
  if (row.data_admissao && !parseDominioDate(row.data_admissao)) {
    errors.push({ row: rowNumber, field: "data_admissao", message: "Data de admissão inválida" });
  }

  // Salary validation (optional but validate format if provided)
  if (row.salario_base && parseDominioSalary(row.salario_base) === null) {
    errors.push({ row: rowNumber, field: "salario_base", message: "Salário inválido" });
  }

  return errors;
}

// Normaliza texto removendo acentos, pontuação e convertendo para minúsculas
function normalizeLabel(text: string): string {
  if (!text) return "";
  return String(text)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // Remove acentos
    .replace(/[:\-\.\(\)\/\\]/g, " ") // Substitui pontuação por espaço
    .replace(/\s+/g, " ") // Normaliza espaços
    .trim();
}

// Mapeamento de rótulos do Domínio para campos internos (versão expandida para Ficha real)
const DOMINIO_LABEL_MAP: Record<string, keyof DominioEmployeeImportRow> = {
  // Matrícula
  "matricula": "matricula",
  "codigo": "matricula",
  "cod": "matricula",
  "registro": "matricula",
  
  // Nome
  "nome": "nome",
  "nome do empregado": "nome",
  "nome empregado": "nome",
  "empregado": "nome",
  "funcionario": "nome",
  "funcionário": "nome",
  "colaborador": "nome",
  "nome completo": "nome",
  "nome do funcionario": "nome",
  
  // CPF
  "cpf": "cpf",
  "c p f": "cpf",
  "cpf do empregado": "cpf",
  
  // RG
  "rg": "rg",
  "identidade": "rg",
  "doc identidade": "rg",
  "documento identidade": "rg",
  "cedula de identidade": "rg",
  "cedula identidade": "rg",
  
  // RG Órgão Emissor
  "orgao emissor": "rg_orgao_emissor",
  "orgao expedidor": "rg_orgao_emissor",
  "emissor": "rg_orgao_emissor",
  "expedidor": "rg_orgao_emissor",
  "org emis": "rg_orgao_emissor",
  "orgaouf emissor": "rg_orgao_emissor",
  "orgao uf emissor": "rg_orgao_emissor",
  
  // RG UF
  "uf rg": "rg_uf",
  "uf identidade": "rg_uf",
  "uf emissao": "rg_uf",
  
  // Data Nascimento
  "data nascimento": "data_nascimento",
  "data de nascimento": "data_nascimento",
  "nascimento": "data_nascimento",
  "dt nascimento": "data_nascimento",
  "dt nasc": "data_nascimento",
  "nasc": "data_nascimento",
  
  // Sexo
  "sexo": "sexo",
  "genero": "sexo",
  
  // Estado Civil
  "estado civil": "estado_civil",
  "est civil": "estado_civil",
  "situacao civil": "estado_civil",
  
  // Filiação Pai
  "nome do pai": "nome_pai",
  "pai": "nome_pai",
  "filiacao pai": "nome_pai",
  "nome pai": "nome_pai",
  
  // Filiação Mãe
  "nome da mae": "nome_mae",
  "nome mae": "nome_mae",
  "mae": "nome_mae",
  "filiacao mae": "nome_mae",
  
  // Nacionalidade
  "nacionalidade": "nacionalidade",
  "nacional": "nacionalidade",
  "pais da nacionalidade": "nacionalidade",
  "pais nacionalidade": "nacionalidade",
  
  // Naturalidade
  "naturalidade": "naturalidade",
  "natural de": "naturalidade",
  "natural": "naturalidade",
  "local do nascimento": "naturalidade",
  "local nascimento": "naturalidade",
  
  // Grau de Instrução / Escolaridade
  "grau de instrucao": "grau_instrucao",
  "grau instrucao": "grau_instrucao",
  "grau de instrução": "grau_instrucao",
  "grau instrução": "grau_instrucao",
  "escolaridade": "grau_instrucao",
  "instrucao": "grau_instrucao",
  "nivel escolar": "grau_instrucao",
  "nivel de escolaridade": "grau_instrucao",
  
  // CTPS
  "ctps": "ctps_numero",
  "ctps numero": "ctps_numero",
  "numero ctps": "ctps_numero",
  "carteira de trabalho": "ctps_numero",
  "cart trabalho": "ctps_numero",
  "n ctps": "ctps_numero",
  
  // CTPS Série
  "serie ctps": "ctps_serie",
  "ctps serie": "ctps_serie",
  "serie": "ctps_serie",
  
  // CTPS UF
  "uf ctps": "ctps_uf",
  "ctps uf": "ctps_uf",
  
  // PIS/PASEP
  "pis": "pis_pasep",
  "pasep": "pis_pasep",
  "pis pasep": "pis_pasep",
  "nit": "pis_pasep",
  "pis nit": "pis_pasep",
  "nr pis": "pis_pasep",
  
  // Título Eleitor
  "titulo eleitor": "titulo_eleitor",
  "titulo de eleitor": "titulo_eleitor",
  "tit eleitor": "titulo_eleitor",
  
  // Zona Eleitoral
  "zona": "titulo_zona",
  "zona eleitoral": "titulo_zona",
  
  // Seção Eleitoral
  "secao": "titulo_secao",
  "secao eleitoral": "titulo_secao",
  
  // Certificado Reservista
  "cert reservista": "reservista",
  "certificado reservista": "reservista",
  "reservista": "reservista",
  "reserv": "reservista",
  
  // Categoria Reservista
  "categoria reservista": "reservista_categoria",
  "cat reservista": "reservista_categoria",
  
  // Endereço do funcionário (Residência - não confundir com Endereço do empregador)
  "residencia": "endereco_rua",
  "endereco residencial": "endereco_rua",
  // NÃO incluir "endereco" sozinho pois pega o endereço do empregador
  "logradouro": "endereco_rua",
  "rua": "endereco_rua",
  "avenida": "endereco_rua",
  
  // Número (quando separado)
  "numero": "endereco_numero",
  "nr": "endereco_numero",
  "n": "endereco_numero",
  "no": "endereco_numero",
  
  // Complemento
  "complemento": "endereco_complemento",
  "compl": "endereco_complemento",
  
  // Bairro
  "bairro": "endereco_bairro",
  
  // Cidade
  "cidade": "endereco_cidade",
  "municipio": "endereco_cidade",
  "mun": "endereco_cidade",
  
  // UF/Estado
  "uf": "endereco_uf",
  "estado": "endereco_uf",
  
  // CEP
  "cep": "endereco_cep",
  "codigo postal": "endereco_cep",
  
  // Data Admissão
  "data admissao": "data_admissao",
  "data de admissao": "data_admissao",
  "dt admissao": "data_admissao",
  "admissao": "data_admissao",
  "adm": "data_admissao",
  "data adm": "data_admissao",
  
  // Cargo
  "cargo": "cargo",
  "funcao": "cargo",
  "cargo funcao": "cargo",
  "ocupacao": "cargo",
  
  // CBO
  "cbo": "cbo",
  "codigo cbo": "cbo",
  "c b o": "cbo",
  
  // Departamento
  "departamento": "departamento",
  "setor": "departamento",
  "lotacao": "departamento",
  "depto": "departamento",
  "dept": "departamento",
  
  // Salário
  "salario": "salario_base",
  "salario base": "salario_base",
  "sal base": "salario_base",
  "remuneracao": "salario_base",
  "valor salario": "salario_base",
  
  // Banco
  "banco": "banco_codigo",
  "cod banco": "banco_codigo",
  "codigo banco": "banco_codigo",
  "nr banco": "banco_codigo",
  "no banco": "banco_codigo",
  
  // Agência
  "agencia": "banco_agencia",
  "ag": "banco_agencia",
  "agencia codigo": "banco_agencia",
  
  // Conta
  "conta": "banco_conta",
  "conta corrente": "banco_conta",
  "nr conta": "banco_conta",
  "numero conta": "banco_conta",
  "conta vinculada": "banco_conta",
  
  // Tipo Conta
  "tipo conta": "banco_tipo_conta",
  "tipo de conta": "banco_tipo_conta",
};

// Rótulos que devem ser IGNORADOS (dados da empresa, não do funcionário)
const IGNORED_LABELS = [
  "empregador",
  "cnpj",
  "endereco", // Endereço do empregador (aparece logo após "Empregador")
  "matricula esocial",
  "autenticar",
  "beneficiarios",
];

// Interface para campos que têm extração especial (valor na próxima linha)
interface ExtractedFieldSpec {
  field: keyof DominioEmployeeImportRow;
  searchNextRow: boolean;
  normalize?: (value: string) => string | null;
}

// Campos que normalmente têm valor na próxima linha no layout Domínio
const FIELDS_WITH_NEXT_ROW_VALUE: ExtractedFieldSpec[] = [
  { field: "cpf", searchNextRow: true },
  { field: "salario_base", searchNextRow: true },
  { field: "data_nascimento", searchNextRow: true },
  { field: "estado_civil", searchNextRow: true },
  { field: "nacionalidade", searchNextRow: true },
  { field: "naturalidade", searchNextRow: true },
  { field: "rg", searchNextRow: true },
  { field: "rg_orgao_emissor", searchNextRow: true },
  { field: "endereco_rua", searchNextRow: true },
  { field: "endereco_bairro", searchNextRow: true },
  { field: "endereco_cidade", searchNextRow: true },
  { field: "endereco_uf", searchNextRow: true },
  { field: "endereco_cep", searchNextRow: true },
  { field: "sexo", searchNextRow: true },
  { field: "nome_pai", searchNextRow: true },
  { field: "nome_mae", searchNextRow: true },
  { field: "grau_instrucao", searchNextRow: true },
];

// Verifica se é um rótulo que deve ser ignorado
function isIgnoredLabel(text: string): boolean {
  const normalized = normalizeLabel(text);
  return IGNORED_LABELS.some(ignored => normalized === ignored || normalized.includes(ignored));
}

// Busca o campo mapeado para um rótulo
function findMappedField(cellText: string): keyof DominioEmployeeImportRow | null {
  const normalized = normalizeLabel(cellText);
  if (!normalized || normalized.length < 2) return null;
  
  // Verifica se é um rótulo ignorado (dados da empresa)
  if (isIgnoredLabel(normalized)) {
    return null;
  }
  
  // Busca exata primeiro
  if (DOMINIO_LABEL_MAP[normalized]) {
    return DOMINIO_LABEL_MAP[normalized];
  }
  
  // Busca parcial mais restritiva - só quando normalized COMEÇA com a chave
  // Isso evita que "empregador" dê match com "empregado"
  for (const [key, field] of Object.entries(DOMINIO_LABEL_MAP)) {
    // Só faz match se a normalização começa exatamente com a chave
    // ou se a chave é um termo completo dentro do texto
    if (normalized.startsWith(key + " ") || normalized === key) {
      return field;
    }
  }
  
  return null;
}

// Verifica se uma célula parece conter um valor (não é rótulo)
function looksLikeValue(cellValue: any): boolean {
  if (cellValue === undefined || cellValue === null || cellValue === "") return false;
  const str = String(cellValue).trim();
  if (str.length === 0) return false;
  
  // Se a célula termina com ":" provavelmente é um rótulo
  if (str.endsWith(":")) return false;
  
  return true;
}

// Extrai valor à direita do rótulo na mesma linha - versão melhorada
// Busca até 30 colunas à direita, pulando células vazias
// Combina valores monetários split (R$ + número)
function findValueToRight(row: any[], colIndex: number, maxDistance = 30): string {
  const collectedParts: string[] = [];
  
  // Log para diagnóstico
  const rowPreview = row.slice(colIndex, colIndex + 10).map(c => String(c ?? "").trim()).filter(Boolean);
  console.log(`[findValueToRight] Starting at col ${colIndex}, row preview: ${JSON.stringify(rowPreview)}`);
  
  for (let j = colIndex + 1; j < row.length && j <= colIndex + maxDistance; j++) {
    const cell = row[j];
    const cellStr = String(cell ?? "").trim();
    
    if (!cellStr) continue; // Skip empty cells
    
    // Verifica se não é outro rótulo conhecido (mas permite "R$" e "Por" como parte do valor)
    const normalized = cellStr.toLowerCase();
    if (cellStr !== "R$" && normalized !== "por" && normalized !== "mês" && normalized !== "mes" && findMappedField(cellStr)) {
      console.log(`[findValueToRight] Stopping at label: "${cellStr}"`);
      break; // Stop at next label
    }
    
    // Se for "R$" sozinho, adiciona e continua buscando o número
    if (cellStr === "R$") {
      collectedParts.push(cellStr);
      continue;
    }
    
    // Se for um número após R$, combina
    if (collectedParts.includes("R$")) {
      // Verifica se parece um valor monetário
      if (/^[\d,\.]+$/.test(cellStr)) {
        collectedParts.push(cellStr);
        const result = collectedParts.join(" ");
        console.log(`[findValueToRight] Found currency value: "${result}"`);
        return result;
      }
    }
    
    // Ignora valores muito curtos que parecem fragmentos (exceto para campos específicos)
    if (cellStr.length < 2 && !/^\d+$/.test(cellStr)) {
      continue;
    }
    
    // Valor normal encontrado
    console.log(`[findValueToRight] Found value: "${cellStr}"`);
    return cellStr;
  }
  
  // Retorna o que foi coletado (caso tenha R$ + algo ou só R$)
  const result = collectedParts.length > 0 ? collectedParts.join(" ") : "";
  if (result) {
    console.log(`[findValueToRight] Returning collected parts: "${result}"`);
  }
  return result;
}

// Busca valor na linha seguinte em múltiplas colunas
// Algumas fichas têm o valor na linha seguinte
function findValueInNextRow(data: any[][], rowIndex: number, colIndex: number): string {
  if (rowIndex + 1 >= data.length) return "";
  
  const nextRow = data[rowIndex + 1];
  if (!nextRow || !Array.isArray(nextRow)) return "";
  
  // Tenta encontrar valor em várias colunas da próxima linha
  // Prioriza colunas próximas ao label, mas também busca mais longe
  const columnsToCheck = [colIndex, colIndex + 1, 1, 2, 3, colIndex + 2, colIndex + 3, 4, 5];
  
  for (const col of columnsToCheck) {
    if (col < 0 || col >= nextRow.length) continue;
    
    const cell = nextRow[col];
    const cellStr = String(cell ?? "").trim();
    
    if (!cellStr) continue;
    if (cellStr.length < 2) continue; // Ignora fragmentos
    
    // Verifica se não é um rótulo
    if (!findMappedField(cellStr)) {
      console.log(`[findValueInNextRow] Found value in next row col ${col}: "${cellStr}"`);
      return cellStr;
    }
  }
  
  return "";
}

function digitsOnly(value: string): string {
  return String(value ?? "").replace(/\D/g, "");
}

function normalizeCPFValue(raw: string): string {
  const digits = digitsOnly(raw);
  if (digits.length === 11) return digits;
  // Em alguns casos o Excel remove o zero à esquerda e vira 10 dígitos
  if (digits.length === 10) return digits.padStart(11, "0");
  return "";
}

// CPF no Domínio costuma estar na linha seguinte (e pode haver textos à direita do rótulo)
function findCPFValue(data: any[][], rowIndex: number, colIndex: number): string {
  const maxDistance = 80;
  const row = data[rowIndex] ?? [];

  // 1) tenta na linha seguinte primeiro (padrão do Domínio)
  const nextRow = data[rowIndex + 1] ?? [];
  if (Array.isArray(nextRow)) {
    const start = Math.max(0, colIndex - 3);
    const end = Math.min(nextRow.length - 1, colIndex + 30);
    for (let c = start; c <= end; c++) {
      const cellStr = String(nextRow[c] ?? "").trim();
      if (!cellStr) continue;
      const cpf = normalizeCPFValue(cellStr);
      if (cpf) return cpf;
    }
  }

  // 2) fallback: procura à direita na mesma linha, mas só aceita valor com 10/11 dígitos
  if (Array.isArray(row)) {
    for (let j = colIndex + 1; j < row.length && j <= colIndex + maxDistance; j++) {
      const cellStr = String(row[j] ?? "").trim();
      if (!cellStr) continue;

      // se achou outro rótulo conhecido, para
      if (findMappedField(cellStr)) break;

      const cpf = normalizeCPFValue(cellStr);
      if (cpf) return cpf;
    }
  }

  return "";
}

function findSalaryValue(data: any[][], rowIndex: number, colIndex: number): string {
  // Layout Domínio: rótulo "Salário" na linha X, valor "R$" e número na linha X+1
  // Prioriza busca na PRÓXIMA linha primeiro.

  const nextRow = data[rowIndex + 1] ?? [];
  if (Array.isArray(nextRow)) {
    let foundRS = false;
    for (let j = 0; j < nextRow.length && j <= colIndex + 200; j++) {
      const cellStr = String(nextRow[j] ?? "").trim();
      if (!cellStr) continue;

      if (cellStr === "R$") {
        foundRS = true;
        continue;
      }

      // Se já passou pelo "R$", aceita valor numérico
      if (foundRS && /^[\d.,]+$/.test(cellStr)) {
        return `R$ ${cellStr}`;
      }

      // Aceita valor já com "R$" junto
      if (/^R\$\s*[\d.,]+$/.test(cellStr)) {
        return cellStr;
      }
    }
  }

  // Fallback: mesma linha (caso o layout seja diferente)
  const row = data[rowIndex] ?? [];
  if (Array.isArray(row)) {
    let foundRS = false;
    for (let j = colIndex + 1; j < row.length && j <= colIndex + 200; j++) {
      const cellStr = String(row[j] ?? "").trim();
      if (!cellStr) continue;

      if (cellStr === "R$") {
        foundRS = true;
        continue;
      }

      if (foundRS && /^[\d.,]+$/.test(cellStr)) {
        return `R$ ${cellStr}`;
      }

      if (/^R\$\s*[\d.,]+$/.test(cellStr)) {
        return cellStr;
      }
    }
  }

  return "";
}

// Busca genérica de valor prioritariamente na linha seguinte (padrão Domínio)
// IMPORTANTE: busca a partir da coluna do rótulo, não do início da linha
function findValueNextRowFirst(data: any[][], rowIndex: number, colIndex: number, maxDistanceSameRow = 30): string {
  // 1) Busca na mesma linha primeiro, à direita do rótulo
  const row = data[rowIndex] ?? [];
  if (Array.isArray(row)) {
    const val = findValueToRight(row, colIndex, maxDistanceSameRow);
    if (val && !val.endsWith(":") && !findMappedField(val)) {
      return val;
    }
  }
  
  // 2) Se não achou, busca na PRÓXIMA linha, mas a partir de uma posição próxima ao rótulo
  const nextRow = data[rowIndex + 1] ?? [];
  if (Array.isArray(nextRow)) {
    // Busca em colunas próximas ao rótulo original
    const startCol = Math.max(0, colIndex - 2);
    const endCol = Math.min(nextRow.length, colIndex + maxDistanceSameRow);
    
    for (let c = startCol; c < endCol; c++) {
      const cellStr = String(nextRow[c] ?? "").trim();
      if (!cellStr || cellStr.length < 2) continue;
      
      // Se for rótulo conhecido, pula
      if (findMappedField(cellStr)) continue;
      
      // Ignora células que terminam com ":" (são rótulos)
      if (cellStr.endsWith(":")) continue;
      
      // Ignora textos que parecem ser títulos ou cabeçalhos
      if (cellStr.toLowerCase().startsWith("data de ")) continue;
      
      return cellStr;
    }
  }
  
  return "";
}

// Busca específica para Data de Nascimento
function findDateValue(data: any[][], rowIndex: number, colIndex: number): string {
  // Primeiro tenta à direita na mesma linha
  const row = data[rowIndex] ?? [];
  for (let j = colIndex + 1; j < row.length && j <= colIndex + 20; j++) {
    const cellStr = String(row[j] ?? "").trim();
    if (!cellStr) continue;
    if (findMappedField(cellStr)) break;
    
    // Verifica se parece uma data
    if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(cellStr) || parseDominioDate(cellStr)) {
      return cellStr;
    }
  }
  
  // Tenta na próxima linha
  const nextRow = data[rowIndex + 1] ?? [];
  const startCol = Math.max(0, colIndex - 2);
  for (let j = startCol; j < nextRow.length && j <= colIndex + 20; j++) {
    const cellStr = String(nextRow[j] ?? "").trim();
    if (!cellStr) continue;
    if (findMappedField(cellStr)) continue;
    
    if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(cellStr) || parseDominioDate(cellStr)) {
      return cellStr;
    }
  }
  
  return "";
}

// Busca específica para Estado Civil (valores específicos)
const ESTADOS_CIVIS_VALIDOS = ["solteiro", "solteira", "casado", "casada", "divorciado", "divorciada", 
  "viuvo", "viuva", "viúvo", "viúva", "separado", "separada", "união estável", "uniao estavel"];

function findEstadoCivilValue(data: any[][], rowIndex: number, colIndex: number): string {
  // Busca à direita na mesma linha
  const row = data[rowIndex] ?? [];
  for (let j = colIndex + 1; j < row.length && j <= colIndex + 20; j++) {
    const cellStr = String(row[j] ?? "").trim();
    if (!cellStr) continue;
    if (findMappedField(cellStr)) break;
    
    const lower = cellStr.toLowerCase();
    if (ESTADOS_CIVIS_VALIDOS.some(e => lower.includes(e))) {
      return normalizeEstadoCivil(cellStr) || cellStr;
    }
  }
  
  // Tenta na próxima linha
  const nextRow = data[rowIndex + 1] ?? [];
  const startCol = Math.max(0, colIndex - 2);
  for (let j = startCol; j < nextRow.length && j <= colIndex + 20; j++) {
    const cellStr = String(nextRow[j] ?? "").trim();
    if (!cellStr) continue;
    if (findMappedField(cellStr)) continue;
    
    const lower = cellStr.toLowerCase();
    if (ESTADOS_CIVIS_VALIDOS.some(e => lower.includes(e))) {
      return normalizeEstadoCivil(cellStr) || cellStr;
    }
  }
  
  return "";
}

// Busca específica para RG (número do documento)
function findDocumentValue(data: any[][], rowIndex: number, colIndex: number): string {
  // Busca à direita na mesma linha
  const row = data[rowIndex] ?? [];
  for (let j = colIndex + 1; j < row.length && j <= colIndex + 20; j++) {
    const cellStr = String(row[j] ?? "").trim();
    if (!cellStr) continue;
    if (findMappedField(cellStr)) break;
    if (cellStr.endsWith(":")) continue;
    if (cellStr.toLowerCase().startsWith("data de ")) continue;
    
    // RG geralmente tem números ou é alfanumérico curto
    if (/^[\d.\-\/]+$/.test(cellStr) || (cellStr.length <= 20 && /\d/.test(cellStr))) {
      return cellStr;
    }
  }
  
  // Tenta na próxima linha
  const nextRow = data[rowIndex + 1] ?? [];
  const startCol = Math.max(0, colIndex - 2);
  for (let j = startCol; j < nextRow.length && j <= colIndex + 20; j++) {
    const cellStr = String(nextRow[j] ?? "").trim();
    if (!cellStr) continue;
    if (findMappedField(cellStr)) continue;
    if (cellStr.endsWith(":")) continue;
    if (cellStr.toLowerCase().startsWith("data de ")) continue;
    
    if (/^[\d.\-\/]+$/.test(cellStr) || (cellStr.length <= 20 && /\d/.test(cellStr))) {
      return cellStr;
    }
  }
  
  return "";
}

// Busca genérica para texto (nacionalidade, naturalidade, etc.)
function findTextValue(data: any[][], rowIndex: number, colIndex: number): string {
  // Busca à direita na mesma linha
  const row = data[rowIndex] ?? [];
  for (let j = colIndex + 1; j < row.length && j <= colIndex + 20; j++) {
    const cellStr = String(row[j] ?? "").trim();
    if (!cellStr || cellStr.length < 2) continue;
    if (findMappedField(cellStr)) break;
    if (cellStr.endsWith(":")) continue;
    
    // Ignora datas e números puros
    if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(cellStr)) continue;
    if (/^[\d.,]+$/.test(cellStr)) continue;
    
    return cellStr;
  }
  
  // Tenta na próxima linha
  const nextRow = data[rowIndex + 1] ?? [];
  const startCol = Math.max(0, colIndex - 2);
  for (let j = startCol; j < nextRow.length && j <= colIndex + 20; j++) {
    const cellStr = String(nextRow[j] ?? "").trim();
    if (!cellStr || cellStr.length < 2) continue;
    if (findMappedField(cellStr)) continue;
    if (cellStr.endsWith(":")) continue;
    
    // Ignora datas e números puros
    if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(cellStr)) continue;
    if (/^[\d.,]+$/.test(cellStr)) continue;
    
    return cellStr;
  }
  
  return "";
}

// Verifica se uma linha contém "REGISTRO DE EMPREGADO" (marcador de início de ficha)
function isEmployeeBlockStart(row: any[]): boolean {
  if (!row || !Array.isArray(row)) return false;
  
  for (const cell of row) {
    const str = String(cell ?? "").trim().toUpperCase();
    if (str.includes("REGISTRO DE EMPREGADO") || str === "REGISTRO DE EMPREGADO") {
      return true;
    }
  }
  return false;
}

// Divide os dados em blocos (um por funcionário) baseado em "REGISTRO DE EMPREGADO"
function splitIntoEmployeeBlocks(data: any[][]): { blocks: any[][][]; startLines: number[] } {
  const blocks: any[][][] = [];
  const startLines: number[] = [];
  let currentBlockStart = -1;
  
  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    
    if (isEmployeeBlockStart(row)) {
      // Se já tínhamos um bloco em andamento, salva ele
      if (currentBlockStart >= 0) {
        blocks.push(data.slice(currentBlockStart, i));
        startLines.push(currentBlockStart);
      }
      currentBlockStart = i;
    }
  }
  
  // Adiciona o último bloco
  if (currentBlockStart >= 0) {
    blocks.push(data.slice(currentBlockStart));
    startLines.push(currentBlockStart);
  }
  
  return { blocks, startLines };
}

// Parser robusto que varre todas as células buscando pares rótulo-valor
function parseRobustVerticalFormat(data: any[][]): {
  employee: Partial<DominioEmployeeImportRow>;
  labelsFound: string[];
  fieldsExtracted: number;
} {
  const employee: Partial<DominioEmployeeImportRow> = {};
  const labelsFound: string[] = [];
  const fieldsSet = new Set<string>();
  
  // Limitar a busca às primeiras 500 linhas por bloco
  const maxRows = Math.min(500, data.length);
  
  for (let i = 0; i < maxRows; i++) {
    const row = data[i];
    if (!row || !Array.isArray(row)) continue;
    
    // Para cada célula na linha
    for (let j = 0; j < row.length; j++) {
      const cell = row[j];
      if (cell === undefined || cell === null) continue;
      
      const cellStr = String(cell).trim();
      if (!cellStr) continue;
      
      // Verifica se a célula contém "rótulo: valor" junto
      if (cellStr.includes(":")) {
        const colonIndex = cellStr.indexOf(":");
        const labelPart = cellStr.substring(0, colonIndex).trim();
        const valuePart = cellStr.substring(colonIndex + 1).trim();
        
        const field = findMappedField(labelPart);
        if (field && valuePart && !fieldsSet.has(field)) {
          // Tratamento especial para endereço completo
          if (field === "endereco_rua" && valuePart.includes(",")) {
            const parsed = parseAddressString(valuePart);
            if (parsed.rua && !fieldsSet.has("endereco_rua")) {
              employee.endereco_rua = parsed.rua;
              fieldsSet.add("endereco_rua");
            }
            if (parsed.numero && !fieldsSet.has("endereco_numero")) {
              employee.endereco_numero = parsed.numero;
              fieldsSet.add("endereco_numero");
            }
            if (parsed.bairro && !fieldsSet.has("endereco_bairro")) {
              employee.endereco_bairro = parsed.bairro;
              fieldsSet.add("endereco_bairro");
            }
            if (parsed.cidade && !fieldsSet.has("endereco_cidade")) {
              employee.endereco_cidade = parsed.cidade;
              fieldsSet.add("endereco_cidade");
            }
            if (parsed.uf && !fieldsSet.has("endereco_uf")) {
              employee.endereco_uf = parsed.uf;
              fieldsSet.add("endereco_uf");
            }
            if (parsed.cep && !fieldsSet.has("endereco_cep")) {
              employee.endereco_cep = parsed.cep;
              fieldsSet.add("endereco_cep");
            }
            labelsFound.push(labelPart);
          } else {
            (employee as any)[field] = valuePart;
            fieldsSet.add(field);
            labelsFound.push(labelPart);
          }
          continue;
        }
      }
      
      // Verifica se a célula é um rótulo conhecido
      const field = findMappedField(cellStr);
      if (field && !fieldsSet.has(field)) {
        let value = "";

        // Campos com extração especial baseada no layout Domínio
        if (field === "cpf") {
          value = findCPFValue(data, i, j);
        } else if (field === "salario_base") {
          value = findSalaryValue(data, i, j);
        } else if (field === "data_nascimento") {
          value = findDateValue(data, i, j);
        } else if (field === "estado_civil") {
          value = findEstadoCivilValue(data, i, j);
        } else if (field === "nacionalidade" || field === "naturalidade") {
          value = findTextValue(data, i, j);
        } else if (field === "rg") {
          value = findDocumentValue(data, i, j);
        } else if (field === "rg_orgao_emissor") {
          // Órgão emissor é texto como "SSP", "SSP/MA", etc.
          value = findTextValue(data, i, j);
        } else if (field === "sexo") {
          value = findTextValue(data, i, j);
          if (value) {
            const normalizedSexo = normalizeSexo(value);
            if (normalizedSexo) value = normalizedSexo;
          }
        } else if (field === "nome_pai" || field === "nome_mae") {
          value = findTextValue(data, i, j);
        } else if (field === "grau_instrucao") {
          value = findTextValue(data, i, j);
        } else if (field === "endereco_rua" || field === "endereco_bairro" || 
                   field === "endereco_cidade" || field === "endereco_uf" || 
                   field === "endereco_cep" || field === "endereco_numero") {
          value = findTextValue(data, i, j);
        } else {
          // Busca padrão: primeiro à direita, depois próxima linha
          value = findValueToRight(row, j, 20);
          
          if (!value) {
            value = findValueInNextRow(data, i, j);
          }
        }
        
        // Log para diagnóstico de campos importantes
        if (field === "nome" || field === "salario_base" || field === "data_nascimento" || 
            field === "estado_civil" || field === "nacionalidade" || field === "rg" ||
            field === "endereco_rua" || field === "grau_instrucao") {
          console.log(`[Parser] Label "${cellStr}" (${field}) at row ${i}, col ${j}. Value found: "${value}"`);
        }
        
        if (value) {
          // Tratamento especial para endereço completo (campo "Residência")
          if (field === "endereco_rua" && value.includes(",")) {
            const parsed = parseAddressString(value);
            if (parsed.rua) {
              employee.endereco_rua = parsed.rua;
              fieldsSet.add("endereco_rua");
            }
            if (parsed.numero && !fieldsSet.has("endereco_numero")) {
              employee.endereco_numero = parsed.numero;
              fieldsSet.add("endereco_numero");
            }
            if (parsed.bairro && !fieldsSet.has("endereco_bairro")) {
              employee.endereco_bairro = parsed.bairro;
              fieldsSet.add("endereco_bairro");
            }
            if (parsed.cidade && !fieldsSet.has("endereco_cidade")) {
              employee.endereco_cidade = parsed.cidade;
              fieldsSet.add("endereco_cidade");
            }
            if (parsed.uf && !fieldsSet.has("endereco_uf")) {
              employee.endereco_uf = parsed.uf;
              fieldsSet.add("endereco_uf");
            }
            if (parsed.cep && !fieldsSet.has("endereco_cep")) {
              employee.endereco_cep = parsed.cep;
              fieldsSet.add("endereco_cep");
            }
          } else {
            (employee as any)[field] = value;
            fieldsSet.add(field);
          }
          labelsFound.push(cellStr);
        }
      }
    }
  }
  
  return {
    employee,
    labelsFound,
    fieldsExtracted: fieldsSet.size,
  };
}

// Verifica quantos rótulos conhecidos existem no arquivo (formato vertical)
function countKnownLabels(data: any[][]): number {
  const foundLabels = new Set<string>();
  const maxRows = Math.min(300, data.length);
  
  for (let i = 0; i < maxRows; i++) {
    const row = data[i];
    if (!row || !Array.isArray(row)) continue;
    
    for (let j = 0; j < row.length; j++) {
      const cell = row[j];
      if (cell === undefined || cell === null) continue;
      
      const cellStr = String(cell).trim();
      if (!cellStr) continue;
      
      // Verifica "rótulo: valor"
      if (cellStr.includes(":")) {
        const labelPart = cellStr.substring(0, cellStr.indexOf(":")).trim();
        if (findMappedField(labelPart)) {
          foundLabels.add(labelPart.toLowerCase());
        }
      }
      
      // Verifica célula como rótulo
      if (findMappedField(cellStr)) {
        foundLabels.add(cellStr.toLowerCase());
      }
    }
  }
  
  return foundLabels.size;
}

// Detecta se o arquivo está em formato vertical (Ficha do Domínio)
function isVerticalFormat(data: any[][]): boolean {
  // Se encontrar 3+ rótulos conhecidos, considera formato vertical/ficha
  const labelCount = countKnownLabels(data);
  console.log(`[Domínio Import] Rótulos conhecidos encontrados: ${labelCount}`);
  return labelCount >= 3;
}

// Extrai dados de formato horizontal (tabela tradicional)
function parseHorizontalFormat(data: any[][]): DominioEmployeeImportRow[] {
  const rows: DominioEmployeeImportRow[] = [];

  // Skip header row (index 0)
  for (let i = 1; i < data.length; i++) {
    const rowData = data[i];
    
    // Skip empty rows
    if (!rowData || rowData.every(cell => !cell || String(cell).trim() === "")) {
      continue;
    }

    const row: DominioEmployeeImportRow = {
      matricula: String(rowData[0] || "").trim(),
      nome: String(rowData[1] || "").trim(),
      cpf: String(rowData[2] || "").trim(),
      rg: String(rowData[3] || "").trim(),
      rg_orgao_emissor: String(rowData[4] || "").trim(),
      rg_uf: String(rowData[5] || "").trim(),
      data_nascimento: String(rowData[6] || "").trim(),
      sexo: String(rowData[7] || "").trim(),
      estado_civil: String(rowData[8] || "").trim(),
      nome_pai: String(rowData[9] || "").trim(),
      nome_mae: String(rowData[10] || "").trim(),
      nacionalidade: String(rowData[11] || "").trim(),
      naturalidade: String(rowData[12] || "").trim(),
      ctps_numero: String(rowData[13] || "").trim(),
      ctps_serie: String(rowData[14] || "").trim(),
      ctps_uf: String(rowData[15] || "").trim(),
      pis_pasep: String(rowData[16] || "").trim(),
      titulo_eleitor: String(rowData[17] || "").trim(),
      titulo_zona: String(rowData[18] || "").trim(),
      titulo_secao: String(rowData[19] || "").trim(),
      reservista: String(rowData[20] || "").trim(),
      reservista_categoria: String(rowData[21] || "").trim(),
      endereco_rua: String(rowData[22] || "").trim(),
      endereco_numero: String(rowData[23] || "").trim(),
      endereco_complemento: String(rowData[24] || "").trim(),
      endereco_bairro: String(rowData[25] || "").trim(),
      endereco_cidade: String(rowData[26] || "").trim(),
      endereco_uf: String(rowData[27] || "").trim(),
      endereco_cep: String(rowData[28] || "").trim(),
      data_admissao: String(rowData[29] || "").trim(),
      cargo: String(rowData[30] || "").trim(),
      cbo: String(rowData[31] || "").trim(),
      departamento: String(rowData[32] || "").trim(),
      salario_base: String(rowData[33] || "").trim(),
      banco_codigo: String(rowData[34] || "").trim(),
      banco_agencia: String(rowData[35] || "").trim(),
      banco_conta: String(rowData[36] || "").trim(),
      banco_tipo_conta: String(rowData[37] || "").trim(),
    };

    // Só adiciona se tiver ao menos nome ou cpf
    if (row.nome || row.cpf) {
      rows.push(row);
    }
  }

  return rows;
}

export function parseDominioEmployeesFromFile(
  data: any[][]
): DominioParseResult {
  const allErrors: DominioImportValidationError[] = [];
  
  console.log("[Domínio Import] Total de linhas recebidas:", data.length);
  
  // Log das primeiras linhas para diagnóstico
  console.log("[Domínio Import] Primeiras 30 linhas do arquivo:");
  for (let i = 0; i < Math.min(30, data.length); i++) {
    const row = data[i];
    if (row && row.some((cell: any) => cell !== undefined && cell !== null && cell !== "")) {
      console.log(`  Linha ${i}: `, JSON.stringify(row.slice(0, 15)));
    }
  }
  
  // Detecta o formato do arquivo (vertical ou horizontal)
  const isVertical = isVerticalFormat(data);
  
  console.log("[Domínio Import] Formato detectado:", isVertical ? "Vertical (Ficha)" : "Horizontal (Tabela)");
  
  let rows: DominioEmployeeImportRow[] = [];
  let diagnostics = {
    totalRows: data.length,
    labelsFound: [] as string[],
    format: "unknown" as "vertical" | "horizontal" | "unknown",
    fieldsExtracted: 0,
    blocksFound: 0,
  };
  
  if (isVertical) {
    // Primeiro, tenta dividir por blocos "REGISTRO DE EMPREGADO"
    const { blocks, startLines } = splitIntoEmployeeBlocks(data);
    
    console.log(`[Domínio Import] Blocos encontrados: ${blocks.length}`);
    
    if (blocks.length > 0) {
      // Processa cada bloco como um funcionário separado
      diagnostics.blocksFound = blocks.length;
      diagnostics.format = "vertical";
      
      for (let blockIndex = 0; blockIndex < blocks.length; blockIndex++) {
        const block = blocks[blockIndex];
        const startLine = startLines[blockIndex];
        
        console.log(`[Domínio Import] Processando bloco ${blockIndex + 1} (linha ${startLine}, ${block.length} linhas)`);
        
        const { employee, labelsFound, fieldsExtracted } = parseRobustVerticalFormat(block);
        
        console.log(`[Domínio Import] Bloco ${blockIndex + 1}: ${fieldsExtracted} campos extraídos`);
        console.log(`[Domínio Import] Dados:`, JSON.stringify(employee, null, 2));
        
        diagnostics.labelsFound.push(...labelsFound);
        diagnostics.fieldsExtracted += fieldsExtracted;
        
        // Adiciona se tiver nome ou cpf
        if (employee.nome || employee.cpf) {
          rows.push(employee as DominioEmployeeImportRow);
        }
      }
    } else {
      // Sem divisores - tenta como bloco único
      console.log("[Domínio Import] Sem marcadores de bloco, processando arquivo como único funcionário");
      
      const { employee, labelsFound, fieldsExtracted } = parseRobustVerticalFormat(data);
      
      diagnostics.format = "vertical";
      diagnostics.labelsFound = labelsFound;
      diagnostics.fieldsExtracted = fieldsExtracted;
      diagnostics.blocksFound = 1;
      
      console.log("[Domínio Import] Campos extraídos:", fieldsExtracted);
      console.log("[Domínio Import] Rótulos encontrados:", labelsFound.join(", "));
      console.log("[Domínio Import] Dados extraídos:", JSON.stringify(employee, null, 2));
      
      // Só adiciona se tiver ao menos nome ou cpf
      if (employee.nome || employee.cpf) {
        rows.push(employee as DominioEmployeeImportRow);
      }
    }
  } else {
    // Formato horizontal (tabela)
    rows = parseHorizontalFormat(data);
    diagnostics.format = "horizontal";
  }
  
  console.log("[Domínio Import] Registros extraídos:", rows.length);
  
  // Valida cada registro
  rows.forEach((row, index) => {
    const rowErrors = validateDominioImportRow(row, index);
    allErrors.push(...rowErrors);
  });

  return { rows, errors: allErrors, diagnostics };
}

export function generateDominioTemplateXLSX(): void {
  const wb = XLSX.utils.book_new();
  
  const exampleData = [
    DOMINIO_IMPORT_HEADERS,
    [
      "001",
      "João da Silva Santos",
      "123.456.789-00",
      "12.345.678-9",
      "SSP",
      "SP",
      "15/03/1985",
      "M",
      "Casado",
      "José da Silva",
      "Maria Santos da Silva",
      "Brasileira",
      "São Paulo/SP",
      "1234567",
      "00123",
      "SP",
      "123.45678.90-1",
      "1234567890",
      "001",
      "0012",
      "1234567890",
      "1ª CAT",
      "Av. Paulista",
      "1000",
      "Apto 101",
      "Bela Vista",
      "São Paulo",
      "SP",
      "01310-100",
      "01/02/2020",
      "Analista de Sistemas",
      "2124-05",
      "TI",
      "5.500,00",
      "341 - Itaú",
      "1234",
      "12345-6",
      "Corrente",
    ],
  ];
  
  const ws = XLSX.utils.aoa_to_sheet(exampleData);
  
  // Set column widths
  ws["!cols"] = [
    { wch: 10 }, // Matrícula
    { wch: 30 }, // Nome
    { wch: 15 }, // CPF
    { wch: 15 }, // RG
    { wch: 12 }, // Órgão Emissor
    { wch: 8 },  // UF RG
    { wch: 12 }, // Data Nascimento
    { wch: 10 }, // Sexo
    { wch: 15 }, // Estado Civil
    { wch: 25 }, // Nome do Pai
    { wch: 25 }, // Nome da Mãe
    { wch: 15 }, // Nacionalidade
    { wch: 20 }, // Naturalidade
    { wch: 12 }, // CTPS Número
    { wch: 10 }, // CTPS Série
    { wch: 8 },  // CTPS UF
    { wch: 18 }, // PIS/PASEP
    { wch: 15 }, // Título Eleitor
    { wch: 8 },  // Zona
    { wch: 8 },  // Seção
    { wch: 15 }, // Cert. Reservista
    { wch: 12 }, // Categoria Reservista
    { wch: 30 }, // Endereço
    { wch: 10 }, // Número
    { wch: 20 }, // Complemento
    { wch: 20 }, // Bairro
    { wch: 20 }, // Cidade
    { wch: 8 },  // UF
    { wch: 12 }, // CEP
    { wch: 12 }, // Data Admissão
    { wch: 25 }, // Cargo/Função
    { wch: 12 }, // CBO
    { wch: 15 }, // Departamento
    { wch: 12 }, // Salário
    { wch: 20 }, // Banco
    { wch: 10 }, // Agência
    { wch: 15 }, // Conta
    { wch: 12 }, // Tipo Conta
  ];
  
  XLSX.utils.book_append_sheet(wb, ws, "Ficha de Empregado");
  XLSX.writeFile(wb, "template_importacao_dominio.xlsx");
}
