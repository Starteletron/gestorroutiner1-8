// Parser para texto extraído do Cartão CNPJ (Comprovante de Inscrição e de Situação Cadastral)

export interface CNAEItem {
  codigo: string;
  descricao: string;
}

export interface CNPJCardData {
  cnpj: string;
  tipo_unidade: "matriz" | "filial";
  data_abertura: string | null;
  razao_social: string;
  nome_fantasia: string | null;
  porte: string | null;
  cnae_principal: string | null;
  cnae_principal_descricao: string | null;
  cnaes_secundarios: CNAEItem[];
  natureza_juridica: string | null;
  endereco_rua: string | null;
  endereco_numero: string | null;
  endereco_complemento: string | null;
  endereco_cep: string | null;
  endereco_bairro: string | null;
  endereco_cidade: string | null;
  endereco_uf: string | null;
  email: string | null;
  telefone: string | null;
  situacao_cadastral: string | null;
  data_situacao_cadastral: string | null;
}

// Normaliza texto para busca (remove acentos, normaliza espaços)
function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Extrai CNPJ no formato XX.XXX.XXX/XXXX-XX
function extractCNPJ(text: string): string | null {
  const match = text.match(/(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/);
  return match ? match[1] : null;
}

// Verifica se é matriz ou filial
function extractTipoUnidade(text: string): "matriz" | "filial" {
  const normalized = text.toUpperCase();
  if (normalized.includes("FILIAL")) return "filial";
  return "matriz";
}

// Extrai data no formato DD/MM/YYYY
function extractDate(text: string, label: string): string | null {
  const normalized = normalizeText(text);
  const pattern = new RegExp(`${label}[\\s\\n]*([0-3]?\\d\\/[0-1]?\\d\\/\\d{4})`, "i");
  const match = normalized.match(pattern);
  if (match) {
    // Converte para formato ISO
    const [day, month, year] = match[1].split("/");
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  return null;
}

// Extrai texto após um rótulo
function extractAfterLabel(text: string, label: string, stopLabels: string[] = []): string | null {
  const normalized = normalizeText(text);
  const labelNormalized = normalizeText(label);
  
  const labelIndex = normalized.toLowerCase().indexOf(labelNormalized.toLowerCase());
  if (labelIndex === -1) return null;
  
  let startIndex = labelIndex + labelNormalized.length;
  let endIndex = normalized.length;
  
  // Encontra o próximo rótulo para delimitar o valor
  for (const stopLabel of stopLabels) {
    const stopNormalized = normalizeText(stopLabel).toLowerCase();
    const stopIndex = normalized.toLowerCase().indexOf(stopNormalized, startIndex);
    if (stopIndex !== -1 && stopIndex < endIndex) {
      endIndex = stopIndex;
    }
  }
  
  const value = normalized.substring(startIndex, endIndex).trim();
  
  // Remove asteriscos (campos vazios no cartão CNPJ)
  if (value === "********" || value.match(/^\*+$/)) return null;
  
  return value || null;
}

// Extrai CNAE principal (código e descrição)
function extractCNAEPrincipal(text: string): { codigo: string | null; descricao: string | null } {
  const normalized = normalizeText(text);
  
  // Busca após "CÓDIGO E DESCRIÇÃO DA ATIVIDADE ECONÔMICA PRINCIPAL"
  const labelIndex = normalized.toLowerCase().indexOf("atividade economica principal");
  if (labelIndex === -1) return { codigo: null, descricao: null };
  
  // Busca até "CÓDIGO E DESCRIÇÃO DAS ATIVIDADES ECONÔMICAS SECUNDÁRIAS"
  const endIndex = normalized.toLowerCase().indexOf("atividades economicas secundarias");
  
  const section = normalized.substring(labelIndex, endIndex !== -1 ? endIndex : undefined);
  
  // Padrão: XX.XX-X-XX - Descrição
  const match = section.match(/(\d{2}\.\d{2}-\d-\d{2})\s*-\s*(.+?)(?:\s+\d{2}\.\d{2}|$)/);
  if (match) {
    return {
      codigo: match[1].replace(/-/g, "").replace(/\./g, ""),
      descricao: match[2].trim(),
    };
  }
  
  return { codigo: null, descricao: null };
}

// Extrai CNAEs secundários com código e descrição
function extractCNAEsSecundarios(text: string): CNAEItem[] {
  const normalized = normalizeText(text);
  
  // Busca após "ATIVIDADES ECONÔMICAS SECUNDÁRIAS"
  const startIndex = normalized.toLowerCase().indexOf("atividades economicas secundarias");
  if (startIndex === -1) return [];
  
  // Busca até "NATUREZA JURÍDICA"
  const endIndex = normalized.toLowerCase().indexOf("natureza juridica");
  
  const section = normalized.substring(startIndex, endIndex !== -1 ? endIndex : undefined);
  
  // Padrão: XX.XX-X-XX - Descrição
  const cnaes: CNAEItem[] = [];
  const regex = /(\d{2}\.\d{2}-\d-\d{2})\s*-\s*([^0-9]+?)(?=\s+\d{2}\.\d{2}-\d-\d{2}|$)/g;
  
  let match;
  while ((match = regex.exec(section)) !== null) {
    const codigo = match[1].replace(/[.\-]/g, "");
    const descricao = match[2].trim();
    if (codigo && descricao) {
      cnaes.push({ codigo, descricao });
    }
  }
  
  return cnaes;
}

// Extrai logradouro (rua) - busca entre LOGRADOURO e NUMERO/NÚMERO
function extractEnderecoRua(text: string): string | null {
  const normalized = normalizeText(text);
  
  // Busca após "LOGRADOURO" até "NUMERO" ou "NÚMERO"
  const logradouroMatch = normalized.match(/LOGRADOURO\s+(.+?)\s+NUMERO\b/i);
  if (logradouroMatch) {
    return logradouroMatch[1].trim() || null;
  }
  
  // Fallback: busca com acento
  const logradouroMatchAccent = normalized.match(/LOGRADOURO\s+(.+?)\s+N[UÚ]MERO\b/i);
  if (logradouroMatchAccent) {
    return logradouroMatchAccent[1].trim() || null;
  }
  
  return null;
}

// Extrai número do endereço - busca especificamente após "NUMERO" seguido de dígitos
function extractEnderecoNumero(text: string): string | null {
  const normalized = normalizeText(text);
  
  // Busca padrão: NUMERO seguido de espaços e dígitos (opcionalmente com letras como 320-A)
  const numeroMatch = normalized.match(/\bNUMERO\s+(\d+[A-Z]?(?:-?[A-Z0-9]*)?)\b/i);
  if (numeroMatch) {
    return numeroMatch[1].trim() || null;
  }
  
  // Fallback: busca com acento
  const numeroMatchAccent = normalized.match(/\bN[UÚ]MERO\s+(\d+[A-Z]?(?:-?[A-Z0-9]*)?)\b/i);
  if (numeroMatchAccent) {
    return numeroMatchAccent[1].trim() || null;
  }
  
  // Último fallback: S/N para sem número
  if (normalized.match(/\bNUMERO\s+S\/?N\b/i) || normalized.match(/\bN[UÚ]MERO\s+S\/?N\b/i)) {
    return "S/N";
  }
  
  return null;
}

// Extrai CEP no formato XX.XXX-XXX ou XXXXX-XXX
function extractCEP(text: string): string | null {
  const match = text.match(/(\d{2}\.?\d{3}-?\d{3})/);
  if (match) {
    return match[1].replace(/\./g, "");
  }
  return null;
}

// Extrai email - busca após "ENDEREÇO ELETRÔNICO" ou qualquer email no texto
function extractEmail(text: string): string | null {
  const normalized = normalizeText(text);
  
  // Regex tolerante a espaços inseridos pelo OCR (ex: "GM AIL.COM")
  const emailWithSpacesRegex = /([a-zA-Z0-9._%+-]+)\s*@\s*([a-zA-Z0-9.\-\s]+?)\s*\.\s*([a-zA-Z]{2,})\b/;
  const toEmail = (m: RegExpMatchArray) => {
    const local = m[1];
    const domain = m[2].replace(/\s+/g, "");
    const tld = m[3];
    return `${local}@${domain}.${tld}`.toLowerCase();
  };
  
  // Primeiro tenta buscar após "ENDEREÇO ELETRÔNICO" ou "ENDERECO ELETRONICO"
  const afterLabelMatch = normalized.match(/ENDERE[CÇ]O\s+ELETR[OÔ]NICO\s+(.{1,120})/i);
  if (afterLabelMatch?.[1]) {
    const candidate = afterLabelMatch[1];
    const m = candidate.match(emailWithSpacesRegex);
    if (m) return toEmail(m);

    // Fallback: remove espaços e tenta novamente no trecho
    const compact = candidate.replace(/\s+/g, "");
    const compactMatch = compact.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    if (compactMatch) return compactMatch[1].toLowerCase();
  }
  
  // Fallback: busca email no texto inteiro tolerando espaços
  const mAll = normalized.match(emailWithSpacesRegex);
  if (mAll) return toEmail(mAll);

  // Último fallback: busca qualquer email "normal" no texto original
  const match = text.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);
  return match ? match[1].toLowerCase() : null;
}

// Extrai telefone
function extractTelefone(text: string): string | null {
  // Busca após "TELEFONE"
  const normalized = normalizeText(text);
  const labelIndex = normalized.toLowerCase().indexOf("telefone");
  if (labelIndex === -1) return null;
  
  const afterLabel = normalized.substring(labelIndex + 8);
  
  // Padrão: (XX) XXXX-XXXX ou (XX) XXXXX-XXXX
  const match = afterLabel.match(/\(?\d{2}\)?\s*\d{4,5}-?\d{4}/);
  if (match) {
    const phone = match[0].trim();
    // Ignora se for só zeros
    if (phone.replace(/\D/g, "").match(/^0+$/)) return null;
    return phone;
  }
  
  return null;
}

// Extrai UF - busca especificamente após "UF" seguido de 2 letras maiúsculas
function extractUF(text: string, afterLabel: string): string | null {
  const normalized = normalizeText(text);
  
  // Lista de UFs válidas do Brasil
  const validUFs = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", 
                    "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", 
                    "RS", "RO", "RR", "SC", "SP", "SE", "TO"];
  
  // Método 1: Busca "UF" seguido de 2 letras (com possível espaço entre elas, ex: "M A" -> "MA")
  const ufSectionMatch = normalized.match(/\bUF\s+([A-Z])\s*([A-Z])\b/i);
  if (ufSectionMatch) {
    const uf = (ufSectionMatch[1] + ufSectionMatch[2]).toUpperCase();
    if (validUFs.includes(uf)) {
      return uf;
    }
  }
  
  // Método 2: Busca "UF" seguido diretamente de 2 letras maiúsculas sem espaço
  const ufDirectMatch = normalized.match(/\bUF\s+([A-Z]{2})\b/i);
  if (ufDirectMatch) {
    const uf = ufDirectMatch[1].toUpperCase();
    if (validUFs.includes(uf)) {
      return uf;
    }
  }
  
  // Método 3: Busca após o label (MUNICÍPIO) pela sequência "cidade UF"
  const labelIndex = normalized.toLowerCase().indexOf(afterLabel.toLowerCase());
  if (labelIndex !== -1) {
    const afterLabelText = normalized.substring(labelIndex + afterLabel.length);
    // Busca padrão: algum texto seguido de espaço e UF (2 letras)
    const match = afterLabelText.match(/^\s*([A-Za-z\s]+?)\s+([A-Z]{2})\b/);
    if (match && match[2] && validUFs.includes(match[2].toUpperCase())) {
      return match[2].toUpperCase();
    }
  }
  
  // Método 4: Busca qualquer UF válida após "UF" no texto com possível espaço entre letras
  for (const uf of validUFs) {
    const ufWithSpace = uf.charAt(0) + "\\s*" + uf.charAt(1);
    const ufPattern = new RegExp(`\\bUF\\s+${ufWithSpace}\\b`, "i");
    if (ufPattern.test(normalized)) {
      return uf;
    }
  }
  
  return null;
}

// Função principal para parsear o texto do Cartão CNPJ
export function parseCNPJCard(text: string): CNPJCardData | null {
  if (!text || text.trim().length < 100) {
    console.log("[CNPJCardParser] Texto muito curto para ser um Cartão CNPJ");
    return null;
  }
  
  const cnpj = extractCNPJ(text);
  if (!cnpj) {
    console.log("[CNPJCardParser] CNPJ não encontrado no texto");
    return null;
  }
  
  const razaoSocial = extractAfterLabel(text, "NOME EMPRESARIAL", [
    "TÍTULO DO ESTABELECIMENTO",
    "PORTE",
    "CÓDIGO E DESCRIÇÃO",
  ]);
  
  if (!razaoSocial) {
    console.log("[CNPJCardParser] Razão Social não encontrada");
    return null;
  }
  
  const cnaePrincipal = extractCNAEPrincipal(text);
  
  const result: CNPJCardData = {
    cnpj,
    tipo_unidade: extractTipoUnidade(text),
    data_abertura: extractDate(text, "DATA DE ABERTURA"),
    razao_social: razaoSocial,
    nome_fantasia: extractAfterLabel(text, "TÍTULO DO ESTABELECIMENTO (NOME DE FANTASIA)", ["PORTE", "CÓDIGO E DESCRIÇÃO"]),
    porte: extractAfterLabel(text, "PORTE", ["CÓDIGO E DESCRIÇÃO"]),
    cnae_principal: cnaePrincipal.codigo,
    cnae_principal_descricao: cnaePrincipal.descricao,
    cnaes_secundarios: extractCNAEsSecundarios(text),
    natureza_juridica: extractAfterLabel(text, "NATUREZA JURÍDICA", ["LOGRADOURO"]),
    endereco_rua: extractEnderecoRua(text),
    endereco_numero: extractEnderecoNumero(text),
    endereco_complemento: extractAfterLabel(text, "COMPLEMENTO", ["CEP", "BAIRRO"]),
    endereco_cep: extractCEP(text),
    endereco_bairro: extractAfterLabel(text, "BAIRRO/DISTRITO", ["MUNICÍPIO", "MUNICIPIO"]),
    endereco_cidade: extractAfterLabel(text, "MUNICÍPIO", ["UF ", "ENDEREÇO ELETRÔNICO"]) || 
                     extractAfterLabel(text, "MUNICIPIO", ["UF ", "ENDEREÇO ELETRÔNICO"]),
    endereco_uf: extractUF(text, "MUNICÍPIO") || extractUF(text, "MUNICIPIO"),
    email: extractEmail(text),
    telefone: extractTelefone(text),
    situacao_cadastral: extractAfterLabel(text, "SITUAÇÃO CADASTRAL", ["DATA DA SITUAÇÃO", "ATIVA", "MOTIVO"]),
    data_situacao_cadastral: extractDate(text, "DATA DA SITUAÇÃO CADASTRAL"),
  };
  
  // Limpa situação cadastral
  if (result.situacao_cadastral) {
    const sit = result.situacao_cadastral.toUpperCase();
    if (sit.includes("ATIVA")) result.situacao_cadastral = "ativa";
    else if (sit.includes("BAIXADA")) result.situacao_cadastral = "baixada";
    else if (sit.includes("SUSPENSA")) result.situacao_cadastral = "suspensa";
    else if (sit.includes("INAPTA")) result.situacao_cadastral = "inapta";
  }
  
  console.log("[CNPJCardParser] Dados extraídos:", result);
  
  return result;
}

// Valida se o texto parece ser um Cartão CNPJ
export function isValidCNPJCardText(text: string): boolean {
  const normalized = normalizeText(text).toLowerCase();
  
  // Verifica se contém marcadores típicos do Cartão CNPJ
  const markers = [
    "cadastro nacional da pessoa juridica",
    "comprovante de inscricao",
    "numero de inscricao",
    "nome empresarial",
    "atividade economica principal",
  ];
  
  let matchCount = 0;
  for (const marker of markers) {
    if (normalized.includes(marker)) matchCount++;
  }
  
  return matchCount >= 3;
}
