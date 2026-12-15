// Template de importação de processos
export const PROCESS_IMPORT_HEADERS = [
  "tipo",
  "titulo",
  "prioridade",
  "prazo_legal",
  "prazo_interno",
  "empresa_cnpj",
  "descricao",
  "socio_nome_completo",
  "socio_cpf",
  "socio_rg",
  "socio_email",
  "socio_telefone",
  "socio_senha_gov",
  "socio_titulo_eleitor",
  "nome_fantasia",
  "cnaes_pretendidos",
  "endereco_cep",
  "endereco_rua",
  "endereco_numero",
  "endereco_bairro",
  "endereco_cidade",
  "endereco_uf",
  "inscricao_imobiliaria",
  "possui_certificado_digital",
  "certificado_tipo",
  "certificado_titular",
  "certificado_validade",
];

export const PROCESS_TYPE_MAP: Record<string, string> = {
  "abertura": "abertura",
  "abertura de empresa": "abertura",
  "alteração": "alteracao",
  "alteracao": "alteracao",
  "alteração contratual": "alteracao",
  "legalização": "legalizacao",
  "legalizacao": "legalizacao",
  "baixa": "baixa",
  "encerramento": "baixa",
  "baixa/encerramento": "baixa",
};

export const PRIORITY_MAP: Record<string, string> = {
  "baixa": "baixa",
  "média": "media",
  "media": "media",
  "alta": "alta",
  "urgente": "urgente",
};

export interface ProcessImportRow {
  tipo: string;
  titulo: string;
  prioridade?: string;
  prazo_legal?: string;
  prazo_interno?: string;
  empresa_cnpj?: string;
  descricao?: string;
  socio_nome_completo?: string;
  socio_cpf?: string;
  socio_rg?: string;
  socio_email?: string;
  socio_telefone?: string;
  socio_senha_gov?: string;
  socio_titulo_eleitor?: string;
  nome_fantasia?: string;
  cnaes_pretendidos?: string;
  endereco_cep?: string;
  endereco_rua?: string;
  endereco_numero?: string;
  endereco_bairro?: string;
  endereco_cidade?: string;
  endereco_uf?: string;
  inscricao_imobiliaria?: string;
  possui_certificado_digital?: string;
  certificado_tipo?: string;
  certificado_titular?: string;
  certificado_validade?: string;
}

export interface ProcessValidationError {
  row: number;
  field: string;
  message: string;
}

export function validateProcessRow(
  row: ProcessImportRow, 
  index: number, 
  companyCNPJs: Map<string, string>
): ProcessValidationError[] {
  const errors: ProcessValidationError[] = [];
  const rowNumber = index + 2; // +2 because header is row 1 and index is 0-based

  // Tipo validation
  const tipoNormalized = PROCESS_TYPE_MAP[row.tipo?.toLowerCase()?.trim() || ""];
  if (!tipoNormalized) {
    errors.push({ 
      row: rowNumber, 
      field: "tipo", 
      message: "Tipo inválido (use: abertura, alteração, legalização ou baixa)" 
    });
  }

  // Título validation
  if (!row.titulo || row.titulo.trim().length < 3) {
    errors.push({ row: rowNumber, field: "titulo", message: "Título obrigatório (mín. 3 caracteres)" });
  }

  // Para tipos que não são abertura, precisa de empresa
  if (tipoNormalized && tipoNormalized !== "abertura") {
    if (!row.empresa_cnpj) {
      errors.push({ row: rowNumber, field: "empresa_cnpj", message: "CNPJ da empresa obrigatório para este tipo" });
    } else {
      const cnpjClean = row.empresa_cnpj.replace(/[^\d]/g, '');
      if (!companyCNPJs.has(cnpjClean)) {
        errors.push({ row: rowNumber, field: "empresa_cnpj", message: "CNPJ não encontrado no sistema" });
      }
    }
  }

  // Para abertura, precisa do nome do sócio
  if (tipoNormalized === "abertura" && !row.socio_nome_completo) {
    errors.push({ row: rowNumber, field: "socio_nome_completo", message: "Nome do sócio obrigatório para abertura" });
  }

  // Validar datas se fornecidas
  if (row.prazo_legal && !isValidDate(row.prazo_legal)) {
    errors.push({ row: rowNumber, field: "prazo_legal", message: "Data inválida (use YYYY-MM-DD ou DD/MM/YYYY)" });
  }

  if (row.prazo_interno && !isValidDate(row.prazo_interno)) {
    errors.push({ row: rowNumber, field: "prazo_interno", message: "Data inválida (use YYYY-MM-DD ou DD/MM/YYYY)" });
  }

  return errors;
}

function isValidDate(dateStr: string): boolean {
  // Accept DD/MM/YYYY or YYYY-MM-DD
  const brFormat = /^\d{2}\/\d{2}\/\d{4}$/;
  const isoFormat = /^\d{4}-\d{2}-\d{2}$/;
  
  if (brFormat.test(dateStr)) {
    const [day, month, year] = dateStr.split('/').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  }
  
  if (isoFormat.test(dateStr)) {
    const date = new Date(dateStr);
    return !isNaN(date.getTime());
  }
  
  return false;
}

export function parseDateString(dateStr: string): string | null {
  if (!dateStr) return null;
  
  const brFormat = /^\d{2}\/\d{2}\/\d{4}$/;
  const isoFormat = /^\d{4}-\d{2}-\d{2}$/;
  
  if (brFormat.test(dateStr)) {
    const [day, month, year] = dateStr.split('/');
    return `${year}-${month}-${day}`;
  }
  
  if (isoFormat.test(dateStr)) {
    return dateStr;
  }
  
  return null;
}

export function generateProcessCSVTemplate(): string {
  const headers = PROCESS_IMPORT_HEADERS.join(",");
  const exampleRow = [
    "abertura",
    "Abertura - Empresa Exemplo LTDA",
    "media",
    "2026-03-15",
    "2026-03-10",
    "",
    "Processo de abertura de empresa",
    "João da Silva",
    "123.456.789-00",
    "12.345.678-9",
    "joao@email.com",
    "(11) 99999-9999",
    "senha123",
    "1234567890",
    "Empresa Exemplo",
    "6201-5/01 - Desenvolvimento de software",
    "01310-100",
    "Av. Paulista",
    "1000",
    "Centro",
    "São Paulo",
    "SP",
    "123456789",
    "sim",
    "e-CPF A1",
    "João da Silva",
    "2027-01-15",
  ].join(",");
  
  return headers + "\n" + exampleRow + "\n";
}
