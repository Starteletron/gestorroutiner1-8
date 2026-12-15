// Template de importação de funcionários/prestadores
import * as XLSX from "xlsx";

export const EMPLOYEE_IMPORT_HEADERS = [
  "Carimbo de data/hora",
  "Informe o nome da empresa",
  "RAZÃO SOCIAL/NOME EMPRESARIAL",
  "Informe seu CNPJ",
  "Nome fantasia",
  "Nome do responsável/Sócio",
  "CPF",
  "Email",
  "Telefone",
  "Função",
  "Data Início do Contrato",
  "Data Fim do Contrato",
  "Valor do Contrato (R$)",
  "CEP",
  "Rua",
  "Número",
  "Complemento",
  "Bairro",
  "Cidade/UF",
  "Código do Banco/Nome",
  "Agência",
  "Conta",
  "Tipo de Conta",
  "PIX",
];

export interface EmployeeImportRow {
  carimbo_data_hora?: string;
  nome_empresa?: string;
  razao_social: string;
  cnpj: string;
  nome_fantasia?: string;
  nome_responsavel?: string;
  cpf?: string;
  email?: string;
  telefone?: string;
  funcao?: string;
  data_inicio_contrato?: string;
  data_fim_contrato?: string;
  valor_contrato?: string;
  cep?: string;
  rua?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade_uf?: string;
  banco_codigo_nome?: string;
  banco_agencia?: string;
  banco_conta?: string;
  banco_tipo_conta?: string;
  pix?: string;
}

export interface EmployeeImportValidationError {
  row: number;
  field: string;
  message: string;
}

export function validateCNPJ(cnpj: string): boolean {
  const cleaned = cnpj.replace(/[^\d]/g, "");

  if (cleaned.length !== 14) return false;
  if (/^(\d)\1+$/.test(cleaned)) return false;

  let sum = 0;
  let weight = 5;
  for (let i = 0; i < 12; i++) {
    sum += parseInt(cleaned[i]) * weight;
    weight = weight === 2 ? 9 : weight - 1;
  }
  let digit = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  if (parseInt(cleaned[12]) !== digit) return false;

  sum = 0;
  weight = 6;
  for (let i = 0; i < 13; i++) {
    sum += parseInt(cleaned[i]) * weight;
    weight = weight === 2 ? 9 : weight - 1;
  }
  digit = sum % 11 < 2 ? 0 : 11 - (sum % 11);
  if (parseInt(cleaned[13]) !== digit) return false;

  return true;
}

export function validateCPF(cpf: string): boolean {
  const cleaned = cpf.replace(/[^\d]/g, "");
  
  if (cleaned.length !== 11) return false;
  if (/^(\d)\1+$/.test(cleaned)) return false;
  
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(cleaned[i]) * (10 - i);
  }
  let digit = (sum * 10) % 11;
  if (digit === 10) digit = 0;
  if (parseInt(cleaned[9]) !== digit) return false;
  
  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += parseInt(cleaned[i]) * (11 - i);
  }
  digit = (sum * 10) % 11;
  if (digit === 10) digit = 0;
  if (parseInt(cleaned[10]) !== digit) return false;
  
  return true;
}

export function parseDate(dateStr: string): string | null {
  if (!dateStr) return null;
  
  // Try DD/MM/YYYY format
  const brMatch = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (brMatch) {
    const [, day, month, year] = brMatch;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  
  // Try YYYY-MM-DD format
  const isoMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return dateStr;
  }
  
  // Try Excel serial date (number)
  const serialNum = parseFloat(dateStr);
  if (!isNaN(serialNum) && serialNum > 0) {
    const date = new Date((serialNum - 25569) * 86400 * 1000);
    if (!isNaN(date.getTime())) {
      return date.toISOString().split("T")[0];
    }
  }
  
  return null;
}

export function parseCurrency(value: string): number | null {
  if (!value) return null;
  
  // Remove R$, spaces, and handle Brazilian number format
  const cleaned = value
    .replace(/R\$\s*/g, "")
    .replace(/\./g, "")
    .replace(",", ".")
    .trim();
  
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}

export function parseCidadeUF(cidadeUf: string): { cidade: string; uf: string } | null {
  if (!cidadeUf) return null;
  
  // Try format "Cidade/UF" or "Cidade - UF" or "Cidade, UF"
  const match = cidadeUf.match(/^(.+?)[\s]*[\/\-,][\s]*([A-Z]{2})$/i);
  if (match) {
    return {
      cidade: match[1].trim(),
      uf: match[2].toUpperCase(),
    };
  }
  
  return null;
}

export function validateEmployeeImportRow(
  row: EmployeeImportRow,
  index: number
): EmployeeImportValidationError[] {
  const errors: EmployeeImportValidationError[] = [];
  const rowNumber = index + 2; // +2 because header is row 1 and index is 0-based

  // CNPJ validation (required)
  if (!row.cnpj) {
    errors.push({ row: rowNumber, field: "cnpj", message: "CNPJ é obrigatório" });
  } else if (!validateCNPJ(row.cnpj)) {
    errors.push({ row: rowNumber, field: "cnpj", message: "CNPJ inválido" });
  }

  // Razão Social validation (required)
  if (!row.razao_social || row.razao_social.trim().length < 2) {
    errors.push({ row: rowNumber, field: "razao_social", message: "Razão Social é obrigatória" });
  }

  // CPF validation (optional but validate if provided)
  if (row.cpf && row.cpf.trim() && !validateCPF(row.cpf)) {
    errors.push({ row: rowNumber, field: "cpf", message: "CPF inválido" });
  }

  // Email validation (optional but validate format if provided)
  if (row.email && row.email.trim()) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(row.email.trim())) {
      errors.push({ row: rowNumber, field: "email", message: "Email inválido" });
    }
  }

  // Date validation
  if (row.data_inicio_contrato && !parseDate(row.data_inicio_contrato)) {
    errors.push({ row: rowNumber, field: "data_inicio_contrato", message: "Data de início inválida" });
  }
  
  if (row.data_fim_contrato && !parseDate(row.data_fim_contrato)) {
    errors.push({ row: rowNumber, field: "data_fim_contrato", message: "Data de fim inválida" });
  }

  // Cidade/UF validation
  if (row.cidade_uf && !parseCidadeUF(row.cidade_uf)) {
    errors.push({ row: rowNumber, field: "cidade_uf", message: "Formato deve ser 'Cidade/UF'" });
  }

  return errors;
}

export function parseEmployeesFromFile(
  data: any[][]
): { rows: EmployeeImportRow[]; errors: EmployeeImportValidationError[] } {
  const rows: EmployeeImportRow[] = [];
  const allErrors: EmployeeImportValidationError[] = [];

  // Skip header row (index 0)
  for (let i = 1; i < data.length; i++) {
    const rowData = data[i];
    
    // Skip empty rows
    if (!rowData || rowData.every(cell => !cell || String(cell).trim() === "")) {
      continue;
    }

    const row: EmployeeImportRow = {
      carimbo_data_hora: String(rowData[0] || "").trim(),
      nome_empresa: String(rowData[1] || "").trim(),
      razao_social: String(rowData[2] || "").trim(),
      cnpj: String(rowData[3] || "").trim(),
      nome_fantasia: String(rowData[4] || "").trim(),
      nome_responsavel: String(rowData[5] || "").trim(),
      cpf: String(rowData[6] || "").trim(),
      email: String(rowData[7] || "").trim(),
      telefone: String(rowData[8] || "").trim(),
      funcao: String(rowData[9] || "").trim(),
      data_inicio_contrato: String(rowData[10] || "").trim(),
      data_fim_contrato: String(rowData[11] || "").trim(),
      valor_contrato: String(rowData[12] || "").trim(),
      cep: String(rowData[13] || "").trim(),
      rua: String(rowData[14] || "").trim(),
      numero: String(rowData[15] || "").trim(),
      complemento: String(rowData[16] || "").trim(),
      bairro: String(rowData[17] || "").trim(),
      cidade_uf: String(rowData[18] || "").trim(),
      banco_codigo_nome: String(rowData[19] || "").trim(),
      banco_agencia: String(rowData[20] || "").trim(),
      banco_conta: String(rowData[21] || "").trim(),
      banco_tipo_conta: String(rowData[22] || "").trim(),
      pix: String(rowData[23] || "").trim(),
    };

    rows.push(row);
    
    const rowErrors = validateEmployeeImportRow(row, rows.length - 1);
    allErrors.push(...rowErrors);
  }

  return { rows, errors: allErrors };
}

export function generateEmployeeTemplateXLSX(): void {
  const wb = XLSX.utils.book_new();
  
  const exampleData = [
    EMPLOYEE_IMPORT_HEADERS,
    [
      "01/01/2024 10:00:00",
      "Empresa Cliente",
      "EMPRESA EXEMPLO LTDA",
      "12.345.678/0001-90",
      "Empresa Exemplo",
      "João da Silva",
      "123.456.789-00",
      "joao@exemplo.com",
      "(11) 99999-9999",
      "Desenvolvedor",
      "01/01/2024",
      "31/12/2024",
      "5.000,00",
      "01310-100",
      "Av. Paulista",
      "1000",
      "Sala 101",
      "Bela Vista",
      "São Paulo/SP",
      "341 - Itaú",
      "1234",
      "12345-6",
      "Corrente",
      "joao@exemplo.com",
    ],
  ];
  
  const ws = XLSX.utils.aoa_to_sheet(exampleData);
  
  // Set column widths
  ws["!cols"] = [
    { wch: 20 }, // Carimbo
    { wch: 25 }, // Nome empresa
    { wch: 35 }, // Razão social
    { wch: 20 }, // CNPJ
    { wch: 25 }, // Nome fantasia
    { wch: 25 }, // Nome responsável
    { wch: 15 }, // CPF
    { wch: 30 }, // Email
    { wch: 18 }, // Telefone
    { wch: 20 }, // Função
    { wch: 18 }, // Data início
    { wch: 18 }, // Data fim
    { wch: 18 }, // Valor
    { wch: 12 }, // CEP
    { wch: 30 }, // Rua
    { wch: 10 }, // Número
    { wch: 20 }, // Complemento
    { wch: 20 }, // Bairro
    { wch: 20 }, // Cidade/UF
    { wch: 20 }, // Código do Banco/Nome
    { wch: 12 }, // Agência
    { wch: 15 }, // Conta
    { wch: 15 }, // Tipo de Conta
    { wch: 30 }, // PIX
  ];
  
  XLSX.utils.book_append_sheet(wb, ws, "Funcionários");
  XLSX.writeFile(wb, "template_importacao_funcionarios.xlsx");
}
