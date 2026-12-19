/** Tipos, validações e formatações do cadastro de Responsáveis Técnicos (Contadores). */

export interface ResponsavelTecnico {
  id: string;
  tenant_id: string;
  nome: string;
  cpf: string;
  data_nascimento: string | null;
  crc_numero: string;
  crc_uf: string;
  crc_categoria: string | null;
  crc_situacao: string;
  cep: string | null;
  logradouro: string | null;
  numero: string | null;
  complemento: string | null;
  bairro: string | null;
  municipio: string | null;
  uf: string | null;
  email: string | null;
  telefone: string | null;
  celular: string | null;
  cargo: string | null;
  observacoes: string | null;
  ativo: boolean;
  created_at: string;
  updated_at: string;
}

export interface ResponsavelTecnicoInput {
  nome: string;
  cpf: string;
  data_nascimento?: string | null;
  crc_numero: string;
  crc_uf: string;
  crc_categoria?: string | null;
  crc_situacao?: string;
  cep?: string | null;
  logradouro?: string | null;
  numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  municipio?: string | null;
  uf?: string | null;
  email?: string | null;
  telefone?: string | null;
  celular?: string | null;
  cargo?: string | null;
  observacoes?: string | null;
  ativo?: boolean;
}

export interface CompanyResponsavelLink {
  id: string;
  company_id: string;
  responsavel_id: string;
  principal: boolean;
  funcao: string | null;
  created_at: string;
  responsavel: ResponsavelTecnico | null;
}

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
  "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export const CRC_CATEGORIAS = [
  "Contador",
  "Técnico em Contabilidade",
  "Contador com registro suspenso",
  "Organização Contábil",
] as const;

export const CRC_SITUACOES = ["ativo", "inativo", "suspenso", "baixado"] as const;

export const onlyDigits = (v: string | null | undefined) => (v || "").replace(/\D/g, "");

/** Validação de CPF (11 dígitos + dígitos verificadores). */
export function isValidCpf(value: string | null | undefined): boolean {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;
  for (let t = 9; t < 11; t++) {
    let sum = 0;
    for (let i = 0; i < t; i++) sum += parseInt(cpf[i], 10) * (t + 1 - i);
    const digit = ((sum * 10) % 11) % 10;
    if (parseInt(cpf[t], 10) !== digit) return false;
  }
  return true;
}

export const formatCpf = (value: string | null | undefined) => {
  const d = onlyDigits(value).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
};

export const formatCep = (value: string | null | undefined) => {
  const d = onlyDigits(value).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

export const formatPhone = (value: string | null | undefined) => {
  const d = onlyDigits(value).slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

/** Valida o formato do número do CRC: 1 a 6 dígitos, opcionalmente seguido de letra (ex.: 12345/O, 1SP123456). */
export function isValidCrc(numero: string | null | undefined, uf?: string | null): boolean {
  const raw = (numero || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!raw) return false;
  // Formato UF + dígitos (ex.: 1SP123456) ou apenas dígitos (ex.: 123456) ou dígitos + letra (12345/O)
  const onlyDigitsForm = /^\d{1,7}[A-Z]?$/.test(raw);
  const ufPrefixed = /^\d?[A-Z]{2}\d{3,7}[A-Z]?$/.test(raw);
  if (!onlyDigitsForm && !ufPrefixed) return false;
  if (uf && ufPrefixed && !raw.includes(uf.toUpperCase())) return false;
  return true;
}

export const normalizeCrc = (numero: string | null | undefined) =>
  (numero || "").trim().toUpperCase().replace(/\s+/g, "");

export const crcLabel = (r: Pick<ResponsavelTecnico, "crc_numero" | "crc_uf"> | null | undefined) =>
  r ? `${r.crc_numero}/${r.crc_uf}` : "";

export const enderecoProfissional = (r: Partial<ResponsavelTecnico> | null | undefined) => {
  if (!r) return "";
  const linha1 = [r.logradouro, r.numero, r.complemento].filter(Boolean).join(", ");
  const linha2 = [r.bairro, r.municipio, r.uf].filter(Boolean).join(" · ");
  const linha3 = r.cep ? `CEP ${formatCep(r.cep)}` : "";
  return [linha1, linha2, linha3].filter(Boolean).join(" — ");
};

export const formatDateBr = (iso: string | null | undefined) => {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
};
