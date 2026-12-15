// Parser para texto colado/extraído de PDF da Ficha de Empregado do Sistema Fortes
// IMPORTANTE: No PDF extraído do Fortes, os VALORES aparecem ANTES dos rótulos!
// Exemplo: "BRENA HELENA COSTA DA SILVA" aparece antes de "Dados Pessoais"
//          "25/01/1996" aparece antes de "Nascimento:"

import { DominioEmployeeImportRow, DominioImportValidationError, DominioParseResult, validateDominioImportRow } from "./dominio-employee-import-template";

// Normaliza texto removendo acentos para tornar regex mais tolerante ao texto extraído do PDF
function normalizeFortesText(input: string): string {
  // NFD separa letras e diacríticos; depois removemos os diacríticos
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Divide o texto em blocos usando "REGISTRO DE EMPREGADO" como separador
function splitIntoBlocks(text: string): string[] {
  const blocks = text.split(/REGISTRO DE EMPREGADO/i);
  return blocks.filter((block) => block.trim().length > 50);
}

// Extrai CPF no formato xxx.xxx.xxx-xx
function extractCPF(block: string): string | null {
  const formatted = block.match(/CPF[:\s]*(\d{3}\.\d{3}\.\d{3}-\d{2})/i);
  if (formatted) return formatted[1];
  
  const digits = block.match(/CPF[:\s]*(\d{11})/i);
  if (digits) return digits[1];
  
  const anywhere = block.match(/(\d{3}\.\d{3}\.\d{3}-\d{2})/);
  if (anywhere) return anywhere[1];
  
  return null;
}

// Extrai salário - busca por "Valor:" no Histórico de Salários
function extractSalary(block: string): string | null {
  // No Fortes, dependendo da extração do PDF, o valor pode aparecer ANTES do rótulo
  // Ex.: "Mês/Ano: 05/2024 Valor: 1.727,19" ou "Mês/Ano: 05/2024 1.727,19 Valor"
  const text = normalizeFortesText(block);
  const lower = text.toLowerCase();

  // Recorta para a seção do histórico (reduz falsos positivos)
  const hsIdx = lower.indexOf("historico de salarios");
  const haystack = hsIdx !== -1 ? text.slice(hsIdx) : text;

  const values: string[] = [];

  // 1) "Valor: 1.727,19" (com ou sem ":")
  for (const m of haystack.matchAll(/Valor\s*:??\s*(\d[\d\.\s]*,\d{2})/gi)) {
    values.push(m[1]);
  }

  // 2) "1.727,19 Valor" (valor antes do rótulo)
  for (const m of haystack.matchAll(/(\d[\d\.\s]*,\d{2})\s*Valor/gi)) {
    values.push(m[1]);
  }

  if (values.length > 0) {
    // pega o último (normalmente o mais recente no histórico)
    const raw = values[values.length - 1];
    const cleaned = raw.replace(/\s+/g, "");
    console.log("[FortesParser] Salário encontrado:", cleaned);
    return `R$ ${cleaned}`;
  }

  console.log("[FortesParser] Salário NÃO encontrado no bloco");
  return null;
}

// Extrai data de admissão
function extractDataAdmissao(block: string): string | null {
  // Usa texto normalizado (sem acentos, espaços únicos)
  const text = normalizeFortesText(block);
  const lower = text.toLowerCase();

  // IMPORTANTE: no Fortes, muitas vezes a linha "Admissão: DD/MM/AAAA" aparece
  // imediatamente ANTES do título "Dados Contratuais".
  // Então não podemos cortar o texto a partir de "Dados Contratuais" (isso remove a admissão).
  // Em vez disso, se o título existir, analisamos uma janela ao redor dele.
  const dcIdx = lower.indexOf("dados contratuais");
  const haystack =
    dcIdx !== -1
      ? text.slice(Math.max(0, dcIdx - 260), Math.min(text.length, dcIdx + 520))
      : text;

  // 1) "Admissao: DD/MM/YYYY" (com ou sem ":")
  const afterLabel = haystack.match(/Admissao\s*:?\s*(\d{2}\/\d{2}\/\d{4})/i);
  if (afterLabel) {
    console.log("[FortesParser] Data admissão encontrada (após rótulo):", afterLabel[1]);
    return afterLabel[1];
  }

  // 2) "DD/MM/YYYY Admissao" (data antes do rótulo)
  const beforeLabel = haystack.match(/(\d{2}\/\d{2}\/\d{4})\s*Admissao/i);
  if (beforeLabel) {
    console.log("[FortesParser] Data admissão encontrada (antes do rótulo):", beforeLabel[1]);
    return beforeLabel[1];
  }

  console.log("[FortesParser] Data admissão NÃO encontrada no bloco");
  return null;
}

// Extrai data de nascimento
// No Fortes PDF extraído, a data aparece ANTES do rótulo "Nascimento:"
function extractDataNascimento(block: string): string | null {
  // Padrão: "25/01/1996 Nascimento:"
  const beforeLabel = block.match(/(\d{2}\/\d{2}\/\d{4})\s*Nascimento/i);
  if (beforeLabel) return beforeLabel[1];
  
  // Fallback: após o rótulo
  const afterLabel = block.match(/Nascimento[:\s]*(\d{2}\/\d{2}\/\d{4})/i);
  if (afterLabel) return afterLabel[1];
  
  return null;
}

// Extrai sexo
function extractSexo(block: string): string | null {
  if (/\bFeminino\b/i.test(block)) return "F";
  if (/\bMasculino\b/i.test(block)) return "M";
  return null;
}

// Extrai estado civil
function extractEstadoCivil(block: string): string | null {
  const pattern = block.match(/Estado Civil[:\s]*(Solteiro|Casado|Divorciado|Viúvo|Viuvo|Separado|União Estável)/i);
  if (pattern) {
    return pattern[1].toLowerCase().replace("viúvo", "viuvo").replace("união estável", "uniao_estavel");
  }
  return null;
}

// Extrai CBO - formato Fortes: "223405-FARMACEUTICO(A)"
function extractCBO(block: string): string | null {
  const pattern = block.match(/CBO\/Cargo[:\s]*(\d{6})/i);
  if (pattern) return pattern[1];
  
  const pattern2 = block.match(/(\d{6})-[A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ]/i);
  if (pattern2) return pattern2[1];
  
  return null;
}

// Extrai cargo - formato Fortes: "223405-FARMACEUTICO(A)"
function extractCargo(block: string): string | null {
  const pattern = block.match(/CBO\/Cargo[:\s]*\d{6}[:\-\s]*([A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ][A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ\s\/\-\.\(\)]+)/i);
  if (pattern) {
    return pattern[1].trim();
  }
  
  // Padrão alternativo: 223405-FARMACEUTICO(A)
  const pattern2 = block.match(/\d{6}-([A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ][A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ\s\/\-\.\(\)]+)/i);
  if (pattern2) {
    return pattern2[1].trim();
  }
  
  return null;
}

// Extrai grau de instrução
function extractGrauInstrucao(block: string): string | null {
  const graus = [
    "Pós-Graduação Completa", "Pós-Graduação Incompleta",
    "Superior Completo", "Superior Incompleto",
    "Ensino Médio Completo", "Ensino Médio Incompleto", "Médio Completo", "Médio Incompleto",
    "Fundamental Completo", "Fundamental Incompleto",
    "Mestrado", "Doutorado"
  ];
  
  for (const grau of graus) {
    if (block.includes(grau)) {
      return grau;
    }
  }
  
  return null;
}

// Extrai etnia/cor
function extractEtnia(block: string): string | null {
  const pattern = block.match(/Etnia ou Raça[:\s]*([A-Za-zÀ-ú]+)/i);
  if (pattern) {
    return pattern[1].trim();
  }
  return null;
}

// Extrai nome do empregado
// No Fortes PDF, o nome aparece na linha antes de "Dados Pessoais"
// Estrutura: "ELCIVAL... JOCILEA... \n 000001 \n BRENA HELENA COSTA DA SILVA \n Dados Pessoais"
function extractNome(block: string): string | null {
  // Padrão 1: Nome aparece antes de "Dados Pessoais", depois de um código numérico
  // Busca: código de 6 dígitos seguido de nome em maiúsculas seguido de "Dados Pessoais"
  const pattern1 = block.match(/\d{6}\s+([A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ][A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ\s]+?)\s*Dados Pessoais/i);
  if (pattern1) {
    const nome = pattern1[1].trim();
    if (nome.length > 5 && nome.split(/\s+/).length >= 2) {
      return nome;
    }
  }
  
  // Padrão 2: Busca linha que aparece sozinha antes de "Dados Pessoais"
  const lines = block.split(/\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const nextLine = lines[i + 1]?.trim() || "";
    
    // Se a próxima linha contém "Dados Pessoais" e esta linha é um nome
    if (nextLine.includes("Dados Pessoais") || nextLine.startsWith("Dados Pessoais")) {
      // Verifica se é um nome válido (maiúsculas, 2+ palavras, sem rótulos)
      if (/^[A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ][A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ\s]+$/.test(line) && 
          line.split(/\s+/).length >= 3 &&
          line.length > 10) {
        return line;
      }
    }
  }
  
  // Padrão 3: Busca nome depois de um número de 6 dígitos (código do funcionário)
  const pattern3 = block.match(/(?:^|\s)(\d{6})\s+([A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ][A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ\s]{10,50}?)(?:\s+Dados|\s+Pai|\s+Nome)/i);
  if (pattern3) {
    return pattern3[2].trim();
  }
  
  return null;
}

// Extrai nomes dos pais
// No Fortes PDF, os nomes dos pais aparecem juntos em uma linha: "PAI_NOME MÃE_NOME"
// Seguido pelo código e depois nome do empregado
function extractPais(block: string): { pai: string | null; mae: string | null } {
  // Busca a linha que contém dois nomes em maiúsculas antes do código do funcionário
  // Padrão: "ELCIVAL FABIO PEREIRA DA SILVA JOCILEA BARROS COSTA \n 000001 \n BRENA..."
  
  const lines = block.split(/\n/);
  
  for (let i = 0; i < lines.length - 2; i++) {
    const line = lines[i].trim();
    const nextLine = lines[i + 1]?.trim() || "";
    const afterNextLine = lines[i + 2]?.trim() || "";
    
    // Se a próxima linha é só um número (código) e a linha depois é um nome
    if (/^\d{6}$/.test(nextLine) && 
        /^[A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ][A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ\s]+$/.test(afterNextLine)) {
      
      // Esta linha provavelmente contém pai + mãe
      // Tenta dividir em dois nomes (cada um com pelo menos 2 palavras)
      const words = line.split(/\s+/);
      if (words.length >= 4) {
        // Tenta encontrar onde dividir (meio aproximado)
        const midPoint = Math.floor(words.length / 2);
        const pai = words.slice(0, midPoint).join(" ");
        const mae = words.slice(midPoint).join(" ");
        
        if (pai.length > 5 && mae.length > 5) {
          return { pai, mae };
        }
      }
    }
  }
  
  // Fallback: busca após rótulos explícitos
  const paiPattern = block.match(/Pai[:\s]+([A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ][A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ\s]+)/i);
  const maePattern = block.match(/Mãe[:\s]+([A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ][A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ\s]+)/i);
  
  return {
    pai: paiPattern ? paiPattern[1].trim() : null,
    mae: maePattern ? maePattern[1].trim() : null,
  };
}

// Extrai naturalidade
function extractNaturalidade(block: string): string | null {
  const pattern = block.match(/Naturalidade[:\s]+([A-Za-zÀ-ú\s]+?)(?:\s+Estado Civil|\s+UF|\n)/i);
  if (pattern) {
    return pattern[1].trim();
  }
  return null;
}

// Extrai nacionalidade
function extractNacionalidade(block: string): string | null {
  const codePattern = block.match(/Nacionalidade[:\s]*(\d+)/i);
  if (codePattern) {
    if (codePattern[1] === "10") return "Brasil";
    return `Código ${codePattern[1]}`;
  }
  return null;
}

// Extrai CTPS
function extractCTPS(block: string): { numero: string | null; serie: string | null; uf: string | null } {
  const ctpsNumero = block.match(/CTPS Número[:\s]*(\d+)/i);
  const ctpsSerie = block.match(/Série[:\s]*(\d+)/i);
  const ctpsUf = block.match(/CTPS.*?UF[:\s]*([A-Z]{2})/i);
  
  return {
    numero: ctpsNumero ? ctpsNumero[1] : null,
    serie: ctpsSerie ? ctpsSerie[1] : null,
    uf: ctpsUf ? ctpsUf[1] : null,
  };
}

// Extrai PIS/PASEP
function extractPIS(block: string): string | null {
  const pattern = block.match(/PIS\/PASEP[:\s]*([\d\.]+)/i);
  if (pattern) return pattern[1].replace(/\./g, "");
  return null;
}

// Extrai RG
function extractRG(block: string): { numero: string | null; orgao: string | null; uf: string | null } {
  const rgNumero = block.match(/RG Número[:\s]*(\d+)/i);
  const rgOrgao = block.match(/Órgão Emissor[:\s]*([A-Z]+)/i);
  const rgUf = block.match(/RG.*?UF[:\s]*([A-Z]{2})/i);
  
  return {
    numero: rgNumero ? rgNumero[1] : null,
    orgao: rgOrgao ? rgOrgao[1] : null,
    uf: rgUf ? rgUf[1] : null,
  };
}

// Extrai endereço do empregado
// No Fortes, o endereço do empregado aparece depois do endereço do empregador
// Estrutura: após "Empregador" vem os dados do empregado
function extractEndereco(block: string): {
  rua: string | null;
  numero: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
  cep: string | null;
} {
  let rua: string | null = null;
  let numero: string | null = null;
  let bairro: string | null = null;
  let cidade: string | null = null;
  let uf: string | null = null;
  let cep: string | null = null;
  
  // O endereço do empregado aparece após "Empregador" ou próximo a "Instrução:"
  // Padrão: "TRAVESSA MANOEL PAVAO DIAS, 135"
  const empregadorIndex = block.indexOf("Empregador");
  if (empregadorIndex !== -1) {
    const afterEmpregador = block.substring(empregadorIndex);
    
    // Busca endereço com número (RUA/TRAVESSA/AVENIDA, NÚMERO)
    const enderecoPattern = afterEmpregador.match(/((?:TRAVESSA|RUA|AVENIDA|AV\.?|R\.?)[A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ\s]+)[,\s]+(\d+)/i);
    if (enderecoPattern) {
      rua = enderecoPattern[1].trim();
      numero = enderecoPattern[2];
    }
    
    // Busca CEP do empregado (segundo CEP no bloco, após o do empregador)
    const allCeps = afterEmpregador.match(/CEP[:\s]*(\d{5}-?\d{3})/gi);
    if (allCeps && allCeps.length > 0) {
      const lastCep = allCeps[allCeps.length - 1];
      const match = lastCep.match(/(\d{5}-?\d{3})/);
      if (match) cep = match[1];
    }
    
    // Busca bairro (após "Bairro:" mas do empregado, não do empregador)
    const bairroMatches = afterEmpregador.match(/Bairro[:\s]+([A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ\s]+?)(?:\s+UF|\s+CEP|\n)/gi);
    if (bairroMatches && bairroMatches.length > 0) {
      // Pega o último bairro encontrado (do empregado)
      const lastBairro = bairroMatches[bairroMatches.length - 1];
      const match = lastBairro.match(/Bairro[:\s]+([A-ZÀÁÂÃÄÉÊÍÓÔÕÚÇ\s]+)/i);
      if (match) bairro = match[1].trim();
    }
    
    // Busca cidade do empregado
    const cidadePattern = afterEmpregador.match(/Cidade[:\s]+([A-Za-zÀ-ú\s]+?)(?:\s+Naturalidade|\s+UF|\n)/i);
    if (cidadePattern) {
      cidade = cidadePattern[1].trim();
    }
    
    // Busca UF do empregado (pega a que aparece perto do CEP/Bairro do empregado)
    const ufMatches = afterEmpregador.match(/UF[:\s]+([A-Z]{2})/gi);
    if (ufMatches && ufMatches.length > 0) {
      // Pega o último UF que não seja do empregador
      const lastUf = ufMatches[ufMatches.length - 1];
      const match = lastUf.match(/([A-Z]{2})/);
      if (match) uf = match[1];
    }
  }
  
  return { rua, numero, bairro, cidade, uf, cep };
}

// Extrai departamento/setor
function extractDepartamento(block: string): string | null {
  const pattern = block.match(/Setor[:\s]*\d*\s*-?\s*([A-Za-zÀ-ú\s]+?)(?:\s+Desligamento|\s+Forma|\n)/i);
  if (pattern) {
    return pattern[1].trim();
  }
  return null;
}

// Extrai todos os campos de um bloco de texto do Fortes
function extractFieldsFromBlock(block: string): DominioEmployeeImportRow {
  const endereco = extractEndereco(block);
  const ctps = extractCTPS(block);
  const rg = extractRG(block);
  const pais = extractPais(block);
  
  const nome = extractNome(block);
  const cpf = extractCPF(block);
  
  console.log("[FortesParser] Nome extraído:", nome);
  console.log("[FortesParser] CPF extraído:", cpf);
  console.log("[FortesParser] Pais extraídos:", pais);
  console.log("[FortesParser] Endereço extraído:", endereco);
  
  return {
    nome: nome || "",
    cpf: cpf || "",
    salario_base: extractSalary(block) || undefined,
    data_admissao: extractDataAdmissao(block) || undefined,
    data_nascimento: extractDataNascimento(block) || undefined,
    cargo: extractCargo(block) || undefined,
    cbo: extractCBO(block) || undefined,
    sexo: extractSexo(block) || undefined,
    estado_civil: extractEstadoCivil(block) || undefined,
    nacionalidade: extractNacionalidade(block) || undefined,
    naturalidade: extractNaturalidade(block) || undefined,
    grau_instrucao: extractGrauInstrucao(block) || undefined,
    nome_pai: pais.pai || undefined,
    nome_mae: pais.mae || undefined,
    rg: rg.numero || undefined,
    rg_orgao_emissor: rg.orgao || undefined,
    rg_uf: rg.uf || undefined,
    ctps_numero: ctps.numero || undefined,
    ctps_serie: ctps.serie || undefined,
    ctps_uf: ctps.uf || undefined,
    pis_pasep: extractPIS(block) || undefined,
    endereco_rua: endereco.rua || undefined,
    endereco_numero: endereco.numero || undefined,
    endereco_bairro: endereco.bairro || undefined,
    endereco_cidade: endereco.cidade || undefined,
    endereco_uf: endereco.uf || undefined,
    endereco_cep: endereco.cep || undefined,
    departamento: extractDepartamento(block) || undefined,
  };
}

// Função principal para parsear texto do Fortes
export function parseFortesTextInput(text: string): DominioParseResult {
  console.log("[FortesTextParser] Texto recebido (primeiros 500 chars):", text.substring(0, 500));
  
  const blocks = splitIntoBlocks(text);
  const rows: DominioEmployeeImportRow[] = [];
  const errors: DominioImportValidationError[] = [];
  
  console.log(`[FortesTextParser] ${blocks.length} blocos encontrados`);
  
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    console.log(`[FortesTextParser] Processando bloco ${i + 1}...`);
    console.log(`[FortesTextParser] Bloco ${i + 1} (primeiros 300 chars):`, block.substring(0, 300));
    
    // DEBUG: Log para encontrar onde estão "Admissão" e "Valor" no bloco
    const lowerBlock = block.toLowerCase();
    const admissaoIdx = lowerBlock.indexOf("admiss");
    const valorIdx = lowerBlock.indexOf("valor");
    const historicoIdx = lowerBlock.indexOf("historico de salario") !== -1 ? lowerBlock.indexOf("historico de salario") : lowerBlock.indexOf("histórico de salário");
    console.log(`[FortesParser] DEBUG índices - Admissão: ${admissaoIdx}, Valor: ${valorIdx}, Histórico: ${historicoIdx}`);
    
    if (admissaoIdx !== -1) {
      console.log(`[FortesParser] DEBUG - Trecho Admissão:`, block.substring(Math.max(0, admissaoIdx - 20), admissaoIdx + 50));
    }
    if (valorIdx !== -1) {
      console.log(`[FortesParser] DEBUG - Trecho Valor:`, block.substring(Math.max(0, valorIdx - 20), valorIdx + 50));
    }
    
    const employee = extractFieldsFromBlock(block);
    
    // Só adiciona se tiver pelo menos nome OU CPF
    if (employee.nome || employee.cpf) {
      rows.push(employee);
      
      const rowErrors = validateDominioImportRow(employee, rows.length);
      errors.push(...rowErrors);
      
      console.log(`[FortesTextParser] Funcionário extraído: ${employee.nome} - CPF: ${employee.cpf}`);
    } else {
      console.log(`[FortesTextParser] Bloco ${i + 1} ignorado - nome e CPF não encontrados`);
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
      labelsFound: ["REGISTRO DE EMPREGADO", "CPF", "CBO/Cargo", "Valor", "Admissão", "Nascimento"],
      format: "vertical",
      fieldsExtracted,
      blocksFound: blocks.length,
    },
  };
}
