import * as XLSX from "xlsx";

// Product import/update template headers
export const PRODUCT_IMPORT_HEADERS = [
  // Identificação
  "nome",
  "nome_fiscal",
  "sku",
  "codigo_fiscal",
  "codigo_barras",
  "gtin",
  "descricao",
  "unidade",
  // Preços
  "preco_venda",
  "preco_bronze",
  "preco_prata",
  "preco_ouro",
  "desconto_fixo_percentual",
  "custo",
  // Estoque
  "estoque",
  "estoque_minimo",
  "servico",
  "ativo",
  // Dimensões
  "peso_kg",
  "peso_liquido",
  "peso_bruto",
  "altura_cm",
  "largura_cm",
  "profundidade_cm",
  // Localização
  "corredor",
  "lado",
  "zona",
  "bloco_prateleira",
  "prateleira",
  "nivel_prateleira",
  // Fiscal básico
  "ncm",
  "cfop",
  "cest",
  "origem",
  "codigo_beneficio_fiscal",
  // ICMS
  "cst_icms",
  "aliquota_icms",
  "modalidade_bc_icms",
  "reducao_bc_icms",
  "tipo_base_icms",
  "percentual_fcp",
  // ICMS ST
  "cst_icms_st",
  "modalidade_bc_icms_st",
  "mva_icms_st",
  "reducao_bc_icms_st",
  "aliquota_icms_st",
  "percentual_fcp_st",
  // PIS/COFINS/IPI
  "cst_pis",
  "aliquota_pis",
  "pis_bc_modalidade",
  "cst_cofins",
  "aliquota_cofins",
  "cofins_bc_modalidade",
  "aliquota_ipi",
  // Reforma tributária
  "cst_ibs",
  "aliquota_ibs",
  "cst_cbs",
  "aliquota_cbs",
  // Outros
  "protocolo_inicial",
  "protocolo_final",
  "imagem_url",
];

export const ORIGEM_OPTIONS = [
  { value: "0", label: "0 - Nacional" },
  { value: "1", label: "1 - Estrangeira - Importação direta" },
  { value: "2", label: "2 - Estrangeira - Adquirida no mercado interno" },
  { value: "3", label: "3 - Nacional - Conteúdo de Importação > 40%" },
  { value: "4", label: "4 - Nacional - Processos básicos" },
  { value: "5", label: "5 - Nacional - Conteúdo de Importação ≤ 40%" },
  { value: "6", label: "6 - Estrangeira - Importação direta, sem similar" },
  { value: "7", label: "7 - Estrangeira - Mercado interno, sem similar" },
  { value: "8", label: "8 - Nacional - Conteúdo de Importação > 70%" },
];

export const CST_ICMS_OPTIONS = [
  { value: "00", label: "00 - Tributada integralmente" },
  { value: "10", label: "10 - Tributada com cobrança do ICMS por ST" },
  { value: "20", label: "20 - Com redução da BC" },
  { value: "30", label: "30 - Isenta/não tributada e com cobrança do ICMS por ST" },
  { value: "40", label: "40 - Isenta" },
  { value: "41", label: "41 - Não tributada" },
  { value: "50", label: "50 - Suspensão" },
  { value: "51", label: "51 - Diferimento" },
  { value: "60", label: "60 - ICMS cobrado por ST" },
  { value: "70", label: "70 - Com redução da BC e cobrança do ICMS por ST" },
  { value: "90", label: "90 - Outros" },
  { value: "101", label: "CSOSN 101 - Tributada pelo Simples Nacional com permissão de crédito" },
  { value: "102", label: "CSOSN 102 - Tributada pelo Simples Nacional sem permissão de crédito" },
  { value: "103", label: "CSOSN 103 - Isenção do ICMS no Simples Nacional para faixa de receita bruta" },
  { value: "201", label: "CSOSN 201 - Tributada pelo Simples Nacional com permissão de crédito e cobrança do ICMS por ST" },
  { value: "202", label: "CSOSN 202 - Tributada sem permissão de crédito e com cobrança do ICMS por ST" },
  { value: "203", label: "CSOSN 203 - Isenção do ICMS no Simples Nacional para faixa de receita bruta e cobrança do ICMS por ST" },
  { value: "300", label: "CSOSN 300 - Imune" },
  { value: "400", label: "CSOSN 400 - Não tributada pelo Simples Nacional" },
  { value: "500", label: "CSOSN 500 - ICMS cobrado anteriormente por ST ou por antecipação" },
  { value: "900", label: "CSOSN 900 - Outros" },
];

export const CST_PIS_COFINS_OPTIONS = [
  { value: "01", label: "01 - Operação Tributável - BC = valor da operação alíquota normal" },
  { value: "02", label: "02 - Operação Tributável - BC = valor da operação alíquota diferenciada" },
  { value: "03", label: "03 - Operação Tributável - BC = quantidade vendida x alíquota" },
  { value: "04", label: "04 - Operação Tributável - Tributação Monofásica - Alíquota Zero" },
  { value: "05", label: "05 - Operação Tributável por ST" },
  { value: "06", label: "06 - Operação Tributável - Alíquota Zero" },
  { value: "07", label: "07 - Operação Isenta da Contribuição" },
  { value: "08", label: "08 - Operação sem Incidência da Contribuição" },
  { value: "09", label: "09 - Operação com Suspensão da Contribuição" },
  { value: "49", label: "49 - Outras Operações de Saída" },
  { value: "99", label: "99 - Outras Operações" },
];

export const MODALIDADE_BC_ICMS_OPTIONS = [
  { value: "0", label: "0 - Margem Valor Agregado (%)" },
  { value: "1", label: "1 - Pauta (valor)" },
  { value: "2", label: "2 - Preço Tabelado Máximo (valor)" },
  { value: "3", label: "3 - Valor da Operação" },
];

export const MODALIDADE_BC_ICMS_ST_OPTIONS = [
  { value: "0", label: "0 - Preço tabelado ou máximo sugerido" },
  { value: "1", label: "1 - Lista Negativa (valor)" },
  { value: "2", label: "2 - Lista Positiva (valor)" },
  { value: "3", label: "3 - Lista Neutra (valor)" },
  { value: "4", label: "4 - Margem Valor Agregado (%)" },
  { value: "5", label: "5 - Pauta (valor)" },
];

export const SIM_NAO_OPTIONS = [
  { value: "sim", label: "Sim" },
  { value: "nao", label: "Não" },
];

export interface ProductImportRow {
  nome?: string;
  nome_fiscal?: string;
  sku?: string;
  codigo_fiscal?: string;
  codigo_barras?: string;
  gtin?: string;
  descricao?: string;
  unidade?: string;
  preco_venda?: number;
  preco_bronze?: number;
  preco_prata?: number;
  preco_ouro?: number;
  desconto_fixo_percentual?: number;
  custo?: number;
  estoque?: number;
  estoque_minimo?: number;
  servico?: string;
  ativo?: string;
  peso_kg?: number;
  peso_liquido?: number;
  peso_bruto?: number;
  altura_cm?: number;
  largura_cm?: number;
  profundidade_cm?: number;
  corredor?: string;
  lado?: string;
  zona?: string;
  bloco_prateleira?: string;
  prateleira?: string;
  nivel_prateleira?: string;
  ncm?: string;
  cfop?: string;
  cest?: string;
  origem?: string;
  codigo_beneficio_fiscal?: string;
  cst_icms?: string;
  aliquota_icms?: number;
  modalidade_bc_icms?: string;
  reducao_bc_icms?: number;
  tipo_base_icms?: string;
  percentual_fcp?: number;
  cst_icms_st?: string;
  modalidade_bc_icms_st?: string;
  mva_icms_st?: number;
  reducao_bc_icms_st?: number;
  aliquota_icms_st?: number;
  percentual_fcp_st?: number;
  cst_pis?: string;
  aliquota_pis?: number;
  pis_bc_modalidade?: string;
  cst_cofins?: string;
  aliquota_cofins?: number;
  cofins_bc_modalidade?: string;
  aliquota_ipi?: number;
  cst_ibs?: string;
  aliquota_ibs?: number;
  cst_cbs?: string;
  aliquota_cbs?: number;
  protocolo_inicial?: string;
  protocolo_final?: string;
  imagem_url?: string;
}

export interface ProductValidationError {
  row: number;
  field: string;
  message: string;
}

export function validateProductRow(row: ProductImportRow, index: number): ProductValidationError[] {
  const errors: ProductValidationError[] = [];
  const rowNumber = index + 2;

  if (!row.nome || String(row.nome).trim().length < 2) {
    errors.push({ row: rowNumber, field: "nome", message: "Nome é obrigatório (mínimo 2 caracteres)" });
  }

  if (row.preco_venda !== undefined && row.preco_venda !== null && String(row.preco_venda) !== "" && isNaN(Number(row.preco_venda))) {
    errors.push({ row: rowNumber, field: "preco_venda", message: "Preço de venda deve ser numérico" });
  }

  if (row.custo !== undefined && row.custo !== null && String(row.custo) !== "" && isNaN(Number(row.custo))) {
    errors.push({ row: rowNumber, field: "custo", message: "Custo deve ser numérico" });
  }

  return errors;
}

const isBlank = (v: any) => v === undefined || v === null || String(v).trim() === "";
const toNum = (v: any) => {
  if (isBlank(v)) return null;
  const n = Number(String(v).replace(",", "."));
  return isNaN(n) ? null : n;
};
const toStr = (v: any) => {
  const s = String(v ?? "").trim();
  return s || null;
};
// Extrai o código de rótulos vindos da aba "Listas" (ex.: "00 - Tributada..." => "00")
const toCode = (v: any) => {
  const s = toStr(v);
  if (!s) return null;
  const m = s.match(/^\s*([A-Za-z0-9]+)\s*-\s*/);
  return m ? m[1] : s;
};
const toInt = (v: any) => {
  const c = toCode(v);
  if (c === null) return null;
  const n = parseInt(c, 10);
  return isNaN(n) ? null : n;
};
const toBool = (v: any, fallback: boolean) => {
  if (isBlank(v)) return fallback;
  const s = String(v).trim().toLowerCase();
  if (["sim", "s", "1", "true", "yes"].includes(s)) return true;
  if (["nao", "não", "n", "0", "false", "no"].includes(s)) return false;
  return fallback;
};

/** Converte a linha da planilha em objeto para INSERT (com defaults). */
export function parseProductRow(row: ProductImportRow) {
  const isService = toBool(row.servico, false);
  const isActive = toBool(row.ativo, true);
  const name = String(row.nome ?? "").trim();

  return {
    name,
    nome_fiscal: toStr(row.nome_fiscal) || name,
    sku: toStr(row.sku),
    codigo_fiscal: toStr(row.codigo_fiscal),
    barcode: toStr(row.codigo_barras),
    gtin: toStr(row.gtin),
    description: toStr(row.descricao),
    unit: toStr(row.unidade) || "un",
    price: toNum(row.preco_venda) ?? 0,
    price_bronze: toNum(row.preco_bronze),
    price_prata: toNum(row.preco_prata),
    price_ouro: toNum(row.preco_ouro),
    fixed_discount_percentage: toNum(row.desconto_fixo_percentual),
    cost: toNum(row.custo) ?? 0,
    stock_quantity: isService ? 0 : (toNum(row.estoque) ?? 0),
    min_stock: toNum(row.estoque_minimo) ?? 0,
    is_service: isService,
    active: isActive,
    peso_kg: toNum(row.peso_kg),
    peso_liquido: toNum(row.peso_liquido),
    peso_bruto: toNum(row.peso_bruto),
    altura_cm: toNum(row.altura_cm),
    largura_cm: toNum(row.largura_cm),
    profundidade_cm: toNum(row.profundidade_cm),
    corredor: toStr(row.corredor),
    lado: toStr(row.lado),
    zona: toStr(row.zona),
    bloco_prateleira: toStr(row.bloco_prateleira),
    prateleira: toStr(row.prateleira),
    nivel_prateleira: toStr(row.nivel_prateleira),
    ncm: toStr(row.ncm),
    cfop: toStr(row.cfop),
    cest: toStr(row.cest),
    origem: toInt(row.origem) ?? 0,
    codigo_beneficio_fiscal: toStr(row.codigo_beneficio_fiscal),
    cst_icms: toCode(row.cst_icms),
    aliquota_icms: toNum(row.aliquota_icms) ?? 0,
    modalidade_bc_icms: toInt(row.modalidade_bc_icms),
    reducao_bc_icms: toNum(row.reducao_bc_icms),
    tipo_base_icms: toStr(row.tipo_base_icms),
    percentual_fcp: toNum(row.percentual_fcp),
    cst_icms_st: toCode(row.cst_icms_st),
    modalidade_bc_icms_st: toInt(row.modalidade_bc_icms_st),
    mva_icms_st: toNum(row.mva_icms_st),
    reducao_bc_icms_st: toNum(row.reducao_bc_icms_st),
    aliquota_icms_st: toNum(row.aliquota_icms_st),
    percentual_fcp_st: toNum(row.percentual_fcp_st),
    cst_pis: toCode(row.cst_pis),
    aliquota_pis: toNum(row.aliquota_pis) ?? 0,
    pis_bc_modalidade: toInt(row.pis_bc_modalidade),
    cst_cofins: toCode(row.cst_cofins),
    aliquota_cofins: toNum(row.aliquota_cofins) ?? 0,
    cofins_bc_modalidade: toInt(row.cofins_bc_modalidade),
    aliquota_ipi: toNum(row.aliquota_ipi) ?? 0,
    cst_ibs: toCode(row.cst_ibs),
    aliquota_ibs: toNum(row.aliquota_ibs),
    cst_cbs: toCode(row.cst_cbs),
    aliquota_cbs: toNum(row.aliquota_cbs),
    protocolo_inicial: toStr(row.protocolo_inicial),
    protocolo_final: toStr(row.protocolo_final),
    image_url: toStr(row.imagem_url),
  };
}

/**
 * Converte a linha em um objeto de UPDATE contendo apenas as colunas
 * efetivamente preenchidas na planilha (células vazias não apagam dados).
 */
export function parseProductRowForUpdate(row: ProductImportRow): Record<string, any> {
  const out: Record<string, any> = {};
  const set = (col: string, key: keyof ProductImportRow, conv: (v: any) => any) => {
    if (!isBlank(row[key])) out[col] = conv(row[key]);
  };

  set("name", "nome", (v) => String(v).trim());
  set("nome_fiscal", "nome_fiscal", toStr);
  set("sku", "sku", toStr);
  set("codigo_fiscal", "codigo_fiscal", toStr);
  set("barcode", "codigo_barras", toStr);
  set("gtin", "gtin", toStr);
  set("description", "descricao", toStr);
  set("unit", "unidade", toStr);
  set("price", "preco_venda", toNum);
  set("price_bronze", "preco_bronze", toNum);
  set("price_prata", "preco_prata", toNum);
  set("price_ouro", "preco_ouro", toNum);
  set("fixed_discount_percentage", "desconto_fixo_percentual", toNum);
  set("cost", "custo", toNum);
  set("stock_quantity", "estoque", toNum);
  set("min_stock", "estoque_minimo", toNum);
  set("is_service", "servico", (v) => toBool(v, false));
  set("active", "ativo", (v) => toBool(v, true));
  set("peso_kg", "peso_kg", toNum);
  set("peso_liquido", "peso_liquido", toNum);
  set("peso_bruto", "peso_bruto", toNum);
  set("altura_cm", "altura_cm", toNum);
  set("largura_cm", "largura_cm", toNum);
  set("profundidade_cm", "profundidade_cm", toNum);
  set("corredor", "corredor", toStr);
  set("lado", "lado", toStr);
  set("zona", "zona", toStr);
  set("bloco_prateleira", "bloco_prateleira", toStr);
  set("prateleira", "prateleira", toStr);
  set("nivel_prateleira", "nivel_prateleira", toStr);
  set("ncm", "ncm", toStr);
  set("cfop", "cfop", toStr);
  set("cest", "cest", toStr);
  set("origem", "origem", toInt);
  set("codigo_beneficio_fiscal", "codigo_beneficio_fiscal", toStr);
  set("cst_icms", "cst_icms", toCode);
  set("aliquota_icms", "aliquota_icms", toNum);
  set("modalidade_bc_icms", "modalidade_bc_icms", toInt);
  set("reducao_bc_icms", "reducao_bc_icms", toNum);
  set("tipo_base_icms", "tipo_base_icms", toStr);
  set("percentual_fcp", "percentual_fcp", toNum);
  set("cst_icms_st", "cst_icms_st", toCode);
  set("modalidade_bc_icms_st", "modalidade_bc_icms_st", toInt);
  set("mva_icms_st", "mva_icms_st", toNum);
  set("reducao_bc_icms_st", "reducao_bc_icms_st", toNum);
  set("aliquota_icms_st", "aliquota_icms_st", toNum);
  set("percentual_fcp_st", "percentual_fcp_st", toNum);
  set("cst_pis", "cst_pis", toCode);
  set("aliquota_pis", "aliquota_pis", toNum);
  set("pis_bc_modalidade", "pis_bc_modalidade", toInt);
  set("cst_cofins", "cst_cofins", toCode);
  set("aliquota_cofins", "aliquota_cofins", toNum);
  set("cofins_bc_modalidade", "cofins_bc_modalidade", toInt);
  set("aliquota_ipi", "aliquota_ipi", toNum);
  set("cst_ibs", "cst_ibs", toCode);
  set("aliquota_ibs", "aliquota_ibs", toNum);
  set("cst_cbs", "cst_cbs", toCode);
  set("aliquota_cbs", "aliquota_cbs", toNum);
  set("protocolo_inicial", "protocolo_inicial", toStr);
  set("protocolo_final", "protocolo_final", toStr);
  set("image_url", "imagem_url", toStr);

  return out;
}

export function generateProductTemplateXLSX(): Blob {
  const wb = XLSX.utils.book_new();

  const ws = XLSX.utils.aoa_to_sheet([PRODUCT_IMPORT_HEADERS]);
  ws["!cols"] = PRODUCT_IMPORT_HEADERS.map((h) => ({ wch: Math.max(h.length + 2, 15) }));
  ws["!freeze"] = { xSplit: "0", ySplit: "1" };

  const listsData: string[][] = [];
  const maxRows = Math.max(
    ORIGEM_OPTIONS.length,
    CST_ICMS_OPTIONS.length,
    CST_PIS_COFINS_OPTIONS.length,
    MODALIDADE_BC_ICMS_OPTIONS.length,
    MODALIDADE_BC_ICMS_ST_OPTIONS.length,
    SIM_NAO_OPTIONS.length
  );

  listsData.push([
    "Origem",
    "CST_ICMS",
    "CST_PIS_COFINS",
    "Modalidade_BC_ICMS",
    "Modalidade_BC_ICMS_ST",
    "Sim_Nao",
  ]);

  for (let i = 0; i < maxRows; i++) {
    listsData.push([
      ORIGEM_OPTIONS[i]?.label || "",
      CST_ICMS_OPTIONS[i]?.label || "",
      CST_PIS_COFINS_OPTIONS[i]?.label || "",
      MODALIDADE_BC_ICMS_OPTIONS[i]?.label || "",
      MODALIDADE_BC_ICMS_ST_OPTIONS[i]?.label || "",
      SIM_NAO_OPTIONS[i]?.label || "",
    ]);
  }

  const wsLists = XLSX.utils.aoa_to_sheet(listsData);
  wsLists["!cols"] = [{ wch: 50 }, { wch: 70 }, { wch: 70 }, { wch: 40 }, { wch: 45 }, { wch: 10 }];

  XLSX.utils.book_append_sheet(wb, ws, "Produtos");
  XLSX.utils.book_append_sheet(wb, wsLists, "Listas");

  const instructionsData = [
    ["INSTRUÇÕES DE PREENCHIMENTO — IMPORTAÇÃO E ATUALIZAÇÃO DE PRODUTOS"],
    [""],
    ["Esta mesma planilha serve para CADASTRAR e para ATUALIZAR produtos."],
    [""],
    ["Como o sistema identifica um produto já existente (nesta ordem):"],
    ["1) codigo_fiscal (código do produto na nota fiscal / cProd)"],
    ["2) sku"],
    ["3) codigo_barras / gtin"],
    ["4) nome (nome interno)"],
    [""],
    ["No modo 'Criar e atualizar' ou 'Somente atualizar':"],
    ["- Se o produto for encontrado, apenas as colunas PREENCHIDAS são atualizadas."],
    ["- Células em branco NÃO apagam os dados já existentes no cadastro."],
    ["- No modo 'Somente criar', produtos já existentes são ignorados."],
    [""],
    ["Campos obrigatórios ao criar:"],
    ["- nome: nome interno do produto (mínimo 2 caracteres)"],
    [""],
    ["Identificação:"],
    ["- nome: nome interno (usado nas telas do sistema)"],
    ["- nome_fiscal: nome que sai no item da nota fiscal (se vazio, usa o nome interno)"],
    ["- codigo_fiscal: código do produto usado na NF (cProd) — chave preferencial de atualização"],
    ["- sku, codigo_barras, gtin: códigos internos/EAN"],
    [""],
    ["Preços e custo (use ponto como separador decimal, ex: 49.90):"],
    ["- preco_venda, preco_bronze, preco_prata, preco_ouro, desconto_fixo_percentual, custo"],
    [""],
    ["Estoque:"],
    ["- estoque, estoque_minimo"],
    ["- servico: 'sim' ou 'nao' (serviço não controla estoque)"],
    ["- ativo: 'sim' ou 'nao' (padrão: sim)"],
    [""],
    ["Dimensões e pesos:"],
    ["- peso_kg, peso_liquido, peso_bruto, altura_cm, largura_cm, profundidade_cm"],
    [""],
    ["Localização no armazém:"],
    ["- corredor, lado, zona, bloco_prateleira, prateleira, nivel_prateleira"],
    [""],
    ["Fiscal (consulte a aba 'Listas' para opções válidas — pode colar o rótulo completo):"],
    ["- ncm, cfop, cest, origem, codigo_beneficio_fiscal"],
    ["- ICMS: cst_icms, aliquota_icms, modalidade_bc_icms, reducao_bc_icms, tipo_base_icms, percentual_fcp"],
    ["- ICMS-ST: cst_icms_st, modalidade_bc_icms_st, mva_icms_st, reducao_bc_icms_st, aliquota_icms_st, percentual_fcp_st"],
    ["- PIS/COFINS/IPI: cst_pis, aliquota_pis, pis_bc_modalidade, cst_cofins, aliquota_cofins, cofins_bc_modalidade, aliquota_ipi"],
    ["- Reforma tributária: cst_ibs, aliquota_ibs, cst_cbs, aliquota_cbs"],
    ["- Alíquotas em percentual (ex: 18 para 18%)"],
    [""],
    ["Outros:"],
    ["- protocolo_inicial, protocolo_final"],
    ["- imagem_url: link direto para a imagem (ex: https://exemplo.com/foto.jpg)"],
  ];

  const wsInstructions = XLSX.utils.aoa_to_sheet(instructionsData);
  wsInstructions["!cols"] = [{ wch: 120 }];
  XLSX.utils.book_append_sheet(wb, wsInstructions, "Instruções");

  const wbOut = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  return new Blob([wbOut], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export function parseProductsFromFile(file: File): Promise<ProductImportRow[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: "array" });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonData = XLSX.utils.sheet_to_json<ProductImportRow>(firstSheet, { defval: "" });
        resolve(jsonData.filter((r) => Object.values(r).some((v) => String(v ?? "").trim() !== "")));
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}
