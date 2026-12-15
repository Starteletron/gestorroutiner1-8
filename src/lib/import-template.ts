// Template de importação de empresas
export const IMPORT_TEMPLATE_HEADERS = [
  "cnpj",
  "razao_social",
  "nome_fantasia",
  "inscricao_estadual",
  "inscricao_municipal",
  "regime_tributario",
  "cnae_principal",
  "cnaes_secundarios",
  "cep",
  "logradouro",
  "numero",
  "complemento",
  "bairro",
  "cidade",
  "uf",
  "telefone",
  "email",
  "certificado_vencimento",
  "certificado_tipo",
  "drive_folder_link",
  "socio1_nome",
  "socio1_email",
  "socio1_cpf",
  "socio1_telefone",
  "socio1_role_cliente",
  "socio2_nome",
  "socio2_email",
  "socio2_cpf",
  "socio2_telefone",
  "socio2_role_cliente",
];

export const REGIME_MAP: Record<string, string> = {
  "mei": "mei",
  "simples": "simples",
  "simples nacional": "simples",
  "lucro presumido": "lucro_presumido",
  "lucro_presumido": "lucro_presumido",
  "presumido": "lucro_presumido",
  "lucro real": "lucro_real",
  "lucro_real": "lucro_real",
  "real": "lucro_real",
};

export const ROLE_MAP: Record<string, string> = {
  "admin": "cliente_admin",
  "cliente_admin": "cliente_admin",
  "gestor": "cliente_gestor",
  "cliente_gestor": "cliente_gestor",
  "financeiro": "cliente_financeiro",
  "cliente_financeiro": "cliente_financeiro",
  "rh": "cliente_rh",
  "cliente_rh": "cliente_rh",
  "readonly": "cliente_readonly",
  "cliente_readonly": "cliente_readonly",
  "leitura": "cliente_readonly",
};

export interface ImportRow {
  cnpj: string;
  razao_social: string;
  nome_fantasia?: string;
  inscricao_estadual?: string;
  inscricao_municipal?: string;
  regime_tributario?: string;
  cnae_principal?: string;
  cnaes_secundarios?: string;
  cep?: string;
  logradouro?: string;
  numero?: string;
  complemento?: string;
  bairro?: string;
  cidade?: string;
  uf?: string;
  telefone?: string;
  email?: string;
  certificado_vencimento?: string;
  certificado_tipo?: string;
  drive_folder_link?: string;
  socio1_nome?: string;
  socio1_email?: string;
  socio1_cpf?: string;
  socio1_telefone?: string;
  socio1_role_cliente?: string;
  socio2_nome?: string;
  socio2_email?: string;
  socio2_cpf?: string;
  socio2_telefone?: string;
  socio2_role_cliente?: string;
}

export interface ValidationError {
  row: number;
  field: string;
  message: string;
}

export function validateCNPJ(cnpj: string): boolean {
  const cleaned = cnpj.replace(/[^\d]/g, '');
  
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

export function validateImportRow(row: ImportRow, index: number, existingCNPJs: Set<string>): ValidationError[] {
  const errors: ValidationError[] = [];
  const rowNumber = index + 2; // +2 because header is row 1 and index is 0-based
  
  // CNPJ validation
  if (!row.cnpj) {
    errors.push({ row: rowNumber, field: "cnpj", message: "CNPJ é obrigatório" });
  } else if (!validateCNPJ(row.cnpj)) {
    errors.push({ row: rowNumber, field: "cnpj", message: "CNPJ inválido" });
  } else if (existingCNPJs.has(row.cnpj.replace(/[^\d]/g, ''))) {
    errors.push({ row: rowNumber, field: "cnpj", message: "CNPJ já cadastrado" });
  }
  
  // Razão Social validation
  if (!row.razao_social || row.razao_social.trim().length < 2) {
    errors.push({ row: rowNumber, field: "razao_social", message: "Razão Social é obrigatória" });
  }
  
  // Cidade/UF validation
  if (!row.cidade || row.cidade.trim().length < 2) {
    errors.push({ row: rowNumber, field: "cidade", message: "Cidade é obrigatória" });
  }
  
  if (!row.uf || row.uf.trim().length !== 2) {
    errors.push({ row: rowNumber, field: "uf", message: "UF é obrigatória (2 letras)" });
  }
  
  return errors;
}

export function generateCSVTemplate(): string {
  return IMPORT_TEMPLATE_HEADERS.join(",") + "\n";
}
