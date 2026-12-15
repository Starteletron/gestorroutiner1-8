// Parser para texto colado da Ficha de Empregado do Sistema Domínio
import { DominioEmployeeImportRow, DominioImportValidationError, DominioParseResult, validateDominioImportRow, parseAddressString } from "./dominio-employee-import-template";

// Normaliza texto removendo acentos e padronizando espaços (tolerante ao texto extraído do PDF)
function normalizeText(input: string): string {
  return String(input)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Divide o texto em blocos usando "REGISTRO DE EMPREGADO" como separador
function splitIntoBlocks(text: string): string[] {
  const blocks = text.split(/REGISTRO DE EMPREGADO/i);
  // Remove o primeiro bloco se estiver vazio (antes do primeiro marcador)
  return blocks.filter((block) => block.trim().length > 50);
}

// Extrai CPF no formato xxx.xxx.xxx-xx ou apenas dígitos
function extractCPF(block: string): string | null {
  // Padrão formatado
  const formatted = block.match(/CPF[:\s]*(\d{3}\.\d{3}\.\d{3}-\d{2})/i);
  if (formatted) return formatted[1];
  
  // Apenas dígitos após CPF
  const digits = block.match(/CPF[:\s]*(\d{11})/i);
  if (digits) return digits[1];
  
  // CPF em qualquer lugar (formatado)
  const anywhere = block.match(/(\d{3}\.\d{3}\.\d{3}-\d{2})/);
  if (anywhere) return anywhere[1];
  
  return null;
}

// Extrai salário no formato R$ x.xxx,xx ou após rótulos como "Salário" / "Valor"
function extractSalary(block: string): string | null {
  const text = normalizeText(block);

  // Padrão 1: "Salário" ou "Salario" seguido de valor
  const salarioLabel = text.match(/Salario\s*[:\s]*R?\$?\s*(\d[\d\.\s]*,\d{2})/i);
  if (salarioLabel) {
    const valor = salarioLabel[1].replace(/\s+/g, "");
    return `R$ ${valor}`;
  }

  // Padrão 2: "Valor" seguido de valor monetário (ex.: "Valor: 1.727,19")
  const valorLabel = text.match(/Valor\s*[:\s]*R?\$?\s*(\d[\d\.\s]*,\d{2})/i);
  if (valorLabel) {
    const valor = valorLabel[1].replace(/\s+/g, "");
    return `R$ ${valor}`;
  }

  // Padrão 3: R$ 1.700,00 em qualquer lugar
  const full = text.match(/R\$\s*(\d{1,3}(?:\.\d{3})*,\d{2})/);
  if (full) return `R$ ${full[1]}`;

  // Padrão 4: Sem R$, mas com formato brasileiro (1.700,00)
  const simple = text.match(/(\d{1,3}(?:\.\d{3})+,\d{2})/);
  if (simple) return `R$ ${simple[1]}`;

  return null;
}

// Extrai data no formato DD/MM/YYYY
function extractDate(block: string, label: string): string | null {
  // Busca padrão: "Data de Admissão" seguido de data
  const pattern = new RegExp(`${label}[:\\s]*(\\d{2}/\\d{2}/\\d{4})`, "i");
  const match = block.match(pattern);
  if (match) return match[1];
  
  return null;
}

// Extrai data de admissão (Domínio): aceita variações de rótulo e texto sem acentos
function extractDataAdmissao(block: string): string | null {
  const text = normalizeText(block);

  const patterns: RegExp[] = [
    /Data de Admissao\s*[:\s]*(\d{2}\/\d{2}\/\d{4})/i,
    /Admissao\s*[:\s]*(\d{2}\/\d{2}\/\d{4})/i,
    /(\d{2}\/\d{2}\/\d{4})\s*(?:Data de Admissao|Admissao)/i,
  ];

  for (const p of patterns) {
    const m = text.match(p);
    if (m) return m[1];
  }

  return null;
}

// Extrai texto após um rótulo específico até o próximo rótulo ou quebra de linha
function extractAfterLabel(block: string, label: string): string | null {
  // Cria padrão para encontrar o rótulo
  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`${escapedLabel}[:\\s]*([^\\n]+)`, "i");
  const match = block.match(pattern);
  if (match) {
    const value = match[1].trim();
    // Ignora se o valor parecer ser outro rótulo
    if (value && !isLikelyLabel(value)) {
      return value;
    }
  }
  return null;
}

// Verifica se um texto parece ser um rótulo (não um valor)
function isLikelyLabel(text: string): boolean {
  const labels = [
    "cpf", "cnpj", "cargo", "função", "cbo", "sexo", "data", "salário", "por",
    "mês", "hora", "categoria", "cor", "grau", "instrução", "telefone", "deficiência",
    "endereço", "empregador", "empregado", "residência", "beneficiários", "filiação",
    "ctps", "título", "fgts", "pis", "observações", "férias", "rescisão"
  ];
  const normalized = text.toLowerCase().trim();
  return labels.some((l) => normalized === l || normalized.startsWith(l + " "));
}

// Extrai sexo
function extractSexo(block: string): string | null {
  if (/sexo[:\s]*feminino/i.test(block)) return "feminino";
  if (/sexo[:\s]*masculino/i.test(block)) return "masculino";
  if (/\bfeminino\b/i.test(block)) return "feminino";
  if (/\bmasculino\b/i.test(block)) return "masculino";
  return null;
}

// Extrai estado civil
function extractEstadoCivil(block: string): string | null {
  const estados = ["solteiro", "casado", "divorciado", "viúvo", "viuvo", "separado", "união estável"];
  for (const estado of estados) {
    const pattern = new RegExp(`\\b${estado}\\b`, "i");
    if (pattern.test(block)) {
      return estado.replace("viúvo", "viuvo").replace("união estável", "uniao_estavel");
    }
  }
  return null;
}

// Extrai CBO (código de 6 dígitos)
function extractCBO(block: string): string | null {
  const match = block.match(/C\.?B\.?O\.?[:\s]*(\d{6})/i);
  if (match) return match[1];
  
  // CBO pode aparecer sozinho como 6 dígitos após "C.B.O."
  const cboLine = block.match(/C\.B\.O\.\s*(\d{6})/i);
  if (cboLine) return cboLine[1];
  
  return null;
}

// Extrai cargo/função
function extractCargo(block: string): string | null {
  // Padrão 1: "Cargo" seguido de texto em maiúsculas (cargo típico)
  // Busca por texto após "Cargo" até encontrar "Função" ou "C.B.O."
  const cargoPattern = block.match(/Cargo\s*\n([A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ][A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ\s\/\-\.]+?)(?=\s*\n|Função|C\.?B\.?O)/i);
  if (cargoPattern) {
    const cargo = cargoPattern[1].trim();
    if (cargo.length > 3 && !isLikelyLabel(cargo)) {
      return cargo;
    }
  }
  
  // Padrão 2: Busca por linha que parece um cargo (maiúsculas, após "Deficiência")
  const lines = block.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    // Se a linha anterior contém "Deficiência" ou "Cargo", a próxima pode ser o cargo
    if (i > 0 && /Deficiência|Cargo/i.test(lines[i-1])) {
      // Cargo geralmente é texto em maiúsculas com "/" ou espaços
      if (/^[A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ][A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ\s\/\-\.]+$/i.test(line) && line.length > 5) {
        return line;
      }
    }
  }
  
  // Padrão 3: Procura por padrões como "ESTETICISTA", "BIOMEDICO", "CONSULTOR"
  const cargoKeywords = block.match(/\b(ESTETICISTA[A-Z\s\/]*|BIOMEDICO[A-Z\s\/]*|CONSULTOR[A-Z\s\/]*|VENDEDOR[A-Z\s\/]*|AUXILIAR[A-Z\s\/]*|TÉCNICO[A-Z\s\/]*|ANALISTA[A-Z\s\/]*|GERENTE[A-Z\s\/]*|SUPERVISOR[A-Z\s\/]*|ASSISTENTE[A-Z\s\/]*|RECEPCIONISTA[A-Z\s\/]*|APLICADOR[A-Z\s\/]*)/i);
  if (cargoKeywords) {
    return cargoKeywords[1].trim();
  }
  
  return null;
}

// Extrai grau de instrução
function extractGrauInstrucao(block: string): string | null {
  const graus = [
    "fundamental incompleto", "fundamental completo",
    "médio incompleto", "médio completo", "ensino médio completo", "ensino médio incompleto",
    "superior incompleto", "superior completo",
    "pós-graduação", "pós graduação", "mestrado", "doutorado"
  ];
  
  for (const grau of graus) {
    const pattern = new RegExp(`\\b${grau}\\b`, "i");
    if (pattern.test(block)) {
      return grau.charAt(0).toUpperCase() + grau.slice(1);
    }
  }
  
  // Tenta extrair após "Grau de instrução"
  const match = block.match(/Grau de instrução[:\s]*([^\n]+)/i);
  if (match) {
    const value = match[1].trim();
    if (value && !isLikelyLabel(value)) {
      return value;
    }
  }
  
  return null;
}

// Extrai cor/raça
function extractCor(block: string): string | null {
  const cores = ["branca", "preta", "parda", "amarela", "indígena"];
  for (const cor of cores) {
    const pattern = new RegExp(`Cor[:\\s]*${cor}`, "i");
    if (pattern.test(block)) {
      return cor.charAt(0).toUpperCase() + cor.slice(1);
    }
  }
  return null;
}

// Extrai nome do empregado
function extractNome(block: string): string | null {
  // O nome geralmente aparece logo após "Empregado" e antes de "Residência"
  // Ou é a primeira linha de texto significativo no bloco
  
  // Padrão 1: Após "Empregado" e antes de "Residência"
  const pattern1 = block.match(/Empregado[\s\n]+([A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ][A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ\s]+?)(?=\s*\n|\s*Residência)/i);
  if (pattern1) {
    const nome = pattern1[1].trim();
    if (nome.length > 3 && !isLikelyLabel(nome)) {
      return nome;
    }
  }
  
  // Padrão 2: Nome em letras maiúsculas que não seja o empregador
  // Procura por nome que aparece 2x no bloco (header e outro lugar)
  const allCapsNames = block.match(/\b([A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ][A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ]+(?:\s+[A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ]+){1,5})\b/g);
  if (allCapsNames) {
    // Filtra nomes que aparecem mais de uma vez (provavelmente o empregado)
    // ou que aparecem após "Empregado"
    for (const name of allCapsNames) {
      const occurrences = (block.match(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length;
      if (occurrences >= 2 && name.length > 10 && !name.includes("EMPREGADO") && !name.includes("REGISTRO")) {
        return name;
      }
    }
  }
  
  return null;
}

// Extrai endereço completo (residência)
function extractEndereco(block: string): ReturnType<typeof parseAddressString> {
  // Padrão 1: Busca por linha com CEP (65xxx-xxx ou similar)
  const cepPattern = block.match(/([A-Za-zÀ-ú\s,]+,\s*\d+[^,]*,\s*[A-Za-zÀ-ú\s]+,\s*[A-Za-zÀ-ú\s]+,\s*[A-Z]{2})[,\s\-]*(?:CEP)?[:\s]*(\d{5}-?\d{3})/i);
  if (cepPattern) {
    const fullAddress = cepPattern[1] + " CEP:" + cepPattern[2];
    return parseAddressString(fullAddress);
  }
  
  // Padrão 2: Busca por "Rua" ou "Avenida" seguido de endereço
  const ruaPattern = block.match(/((?:Rua|Avenida|Av|R\.?)\s+[A-Za-zÀ-ú\s]+,\s*\d+[^,]*,[^,]+,[^,]+,\s*[A-Z]{2})[,\s\-]*(?:CEP)?[:\s]*(\d{5}-?\d{3})/i);
  if (ruaPattern) {
    const fullAddress = ruaPattern[1] + " CEP:" + ruaPattern[2];
    return parseAddressString(fullAddress);
  }
  
  // Padrão 3: Busca linha após "Residência" que contém CEP
  const lines = block.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/CEP[:\s]*\d{5}-?\d{3}/i.test(line) || /\d{5}-\d{3}/.test(line)) {
      // Combina com a linha anterior se existir
      const prevLine = i > 0 ? lines[i-1].trim() : "";
      const combinedLine = prevLine.includes("Residência") ? line : prevLine + " " + line;
      return parseAddressString(combinedLine);
    }
  }
  
  return { rua: "", numero: "", bairro: "", cidade: "", uf: "", cep: "" };
}

// Extrai órgão emissor do RG
function extractOrgaoEmissor(block: string): string | null {
  // SSP é o órgão mais comum, busca primeiro
  if (/\bSSP\b/.test(block)) return "SSP";
  
  // Outros órgãos comuns
  const orgaos = ["SSP", "DETRAN", "IFP", "PC", "PM", "SESP", "SDS", "SEJUSP", "POLITEC"];
  for (const orgao of orgaos) {
    if (new RegExp(`\\b${orgao}\\b`, "i").test(block)) {
      return orgao.toUpperCase();
    }
  }
  
  return null;
}

// Extrai nacionalidade
function extractNacionalidade(block: string): string | null {
  // Procura por "BRASIL" explícito no texto (país da nacionalidade)
  if (/\bBRASIL\b/i.test(block)) return "Brasil";
  if (/\bbrasileiro\b/i.test(block)) return "Brasil";
  if (/\bbrasileira\b/i.test(block)) return "Brasil";
  
  // Se não encontrou, não retorna "Estado" por engano
  return null;
}

// Extrai todos os campos de um bloco de texto
function extractFieldsFromBlock(block: string): DominioEmployeeImportRow {
  const endereco = extractEndereco(block);
  
  return {
    nome: extractNome(block) || "",
    cpf: extractCPF(block) || "",
    salario_base: extractSalary(block) || undefined,
    data_admissao: extractDataAdmissao(block) || undefined,
    data_nascimento: extractDate(block, "Data de nascimento") || undefined,
    cargo: extractCargo(block) || undefined,
    cbo: extractCBO(block) || undefined,
    sexo: extractSexo(block) || undefined,
    estado_civil: extractEstadoCivil(block) || undefined,
    nacionalidade: extractNacionalidade(block) || undefined,
    grau_instrucao: extractGrauInstrucao(block) || undefined,
    rg_orgao_emissor: extractOrgaoEmissor(block) || undefined,
    endereco_rua: endereco.rua || undefined,
    endereco_numero: endereco.numero || undefined,
    endereco_bairro: endereco.bairro || undefined,
    endereco_cidade: endereco.cidade || undefined,
    endereco_uf: endereco.uf || undefined,
    endereco_cep: endereco.cep || undefined,
  };
}

// Função principal para parsear texto colado do Domínio
export function parseDominioTextInput(text: string): DominioParseResult {
  const blocks = splitIntoBlocks(text);
  const rows: DominioEmployeeImportRow[] = [];
  const errors: DominioImportValidationError[] = [];
  
  console.log(`[DominioTextParser] ${blocks.length} blocos encontrados`);
  
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    console.log(`[DominioTextParser] Processando bloco ${i + 1}...`);
    
    const employee = extractFieldsFromBlock(block);
    
    // Só adiciona se tiver pelo menos nome e CPF
    if (employee.nome && employee.cpf) {
      rows.push(employee);
      
      // Valida o registro
      const rowErrors = validateDominioImportRow(employee, rows.length);
      errors.push(...rowErrors);
      
      console.log(`[DominioTextParser] Funcionário extraído: ${employee.nome} - CPF: ${employee.cpf}`);
    } else {
      console.log(`[DominioTextParser] Bloco ${i + 1} ignorado - nome ou CPF não encontrado`);
    }
  }
  
  // Calcula campos extraídos
  let fieldsExtracted = 0;
  for (const row of rows) {
    fieldsExtracted += Object.values(row).filter((v) => v !== undefined && v !== null && v !== "").length;
  }
  
  return {
    rows,
    errors,
    diagnostics: {
      totalRows: blocks.length,
      labelsFound: ["REGISTRO DE EMPREGADO", "CPF", "Cargo", "C.B.O.", "Salário", "Data de Admissão"],
      format: "vertical",
      fieldsExtracted,
      blocksFound: blocks.length,
    },
  };
}
