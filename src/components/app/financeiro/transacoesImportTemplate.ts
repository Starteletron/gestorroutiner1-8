import { supabase } from "@/integrations/supabase/client";

export interface OptionItem {
  id: string;
  label: string;
  tipo?: string | null;
}

export interface ImportLists {
  categorias: OptionItem[];
  centrosCusto: OptionItem[];
  contasBancarias: OptionItem[];
  colaboradores: OptionItem[];
}

export const normalizeKey = (value: unknown) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

export async function fetchImportLists(companyId: string): Promise<ImportLists> {
  const [cats, centros, contas, membros] = await Promise.all([
    supabase
      .from("financial_categories")
      .select("id, nome, tipo, ativo, company_id")
      .or(`company_id.eq.${companyId},company_id.is.null`)
      .order("nome"),
    supabase
      .from("cost_centers")
      .select("id, nome, codigo, ativo")
      .eq("company_id", companyId)
      .order("nome"),
    supabase
      .from("company_bank_accounts")
      .select("id, banco, agencia, conta, ativo")
      .eq("company_id", companyId)
      .order("banco"),
    supabase
      .from("company_members")
      .select("id, nome, status")
      .eq("company_id", companyId)
      .order("nome"),
  ]);

  return {
    categorias: (cats.data || [])
      .filter((c: any) => c.ativo !== false)
      .map((c: any) => ({ id: c.id, label: c.nome, tipo: c.tipo })),
    centrosCusto: (centros.data || [])
      .filter((c: any) => c.ativo !== false)
      .map((c: any) => ({ id: c.id, label: c.codigo ? `${c.codigo} - ${c.nome}` : c.nome })),
    contasBancarias: (contas.data || [])
      .filter((c: any) => c.ativo !== false)
      .map((c: any) => ({
        id: c.id,
        label: [c.banco, c.agencia, c.conta].filter(Boolean).join(" - "),
      })),
    colaboradores: (membros.data || [])
      .filter((m: any) => !m.status || m.status === "ativo")
      .map((m: any) => ({ id: m.id, label: m.nome })),
  };
}

const HEADERS = [
  { key: "tipo", header: "Tipo*", width: 14 },
  { key: "descricao", header: "Descrição*", width: 38 },
  { key: "valor", header: "Valor*", width: 14 },
  { key: "data_vencimento", header: "Data de vencimento*", width: 20 },
  { key: "status", header: "Status", width: 14 },
  { key: "data_pagamento", header: "Data de pagamento", width: 20 },
  { key: "categoria", header: "Categoria", width: 30 },
  { key: "centro_custo", header: "Centro de custo", width: 30 },
  { key: "conta_bancaria", header: "Conta bancária", width: 30 },
  { key: "colaborador", header: "Colaborador/Vendedor", width: 26 },
  { key: "numero_nota", header: "Número da nota", width: 18 },
  { key: "sem_documento_fiscal", header: "Sem documento fiscal", width: 20 },
  { key: "codigo_extrato", header: "Código do lançamento", width: 20 },
  { key: "observacao", header: "Observação", width: 40 },
] as const;

export type TemplateColumnKey = (typeof HEADERS)[number]["key"];

const colLetter = (index: number) => {
  let n = index;
  let s = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

const MAX_ROWS = 501; // linhas 2..501

export async function buildImportTemplate(lists: ImportLists): Promise<Blob> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "Gestor Routiner";
  const ws = wb.addWorksheet("Lançamentos", { views: [{ state: "frozen", ySplit: 1 }] });
  const listsSheet = wb.addWorksheet("Listas");
  const help = wb.addWorksheet("Instruções");

  ws.columns = HEADERS.map((h) => ({ header: h.header, key: h.key, width: h.width }));
  const headerRow = ws.getRow(1);
  headerRow.font = { name: "Arial", bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F3864" } };
  headerRow.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  headerRow.height = 28;

  // Listas auxiliares
  const listDefs: { title: string; values: string[] }[] = [
    { title: "Tipo", values: ["Receita", "Despesa"] },
    { title: "Status", values: ["Pago", "Pendente"] },
    { title: "SimNao", values: ["Não", "Sim"] },
    { title: "Categoria", values: lists.categorias.map((c) => c.label) },
    { title: "CentroCusto", values: lists.centrosCusto.map((c) => c.label) },
    { title: "ContaBancaria", values: lists.contasBancarias.map((c) => c.label) },
    { title: "Colaborador", values: lists.colaboradores.map((c) => c.label) },
  ];

  listDefs.forEach((def, i) => {
    const col = listsSheet.getColumn(i + 1);
    col.width = 34;
    listsSheet.getCell(1, i + 1).value = def.title;
    listsSheet.getCell(1, i + 1).font = { bold: true };
    def.values.forEach((v, r) => {
      listsSheet.getCell(r + 2, i + 1).value = v;
    });
  });
  listsSheet.state = "veryHidden";

  const addValidation = (columnKey: TemplateColumnKey, listIndex: number, allowBlank = true) => {
    const def = listDefs[listIndex];
    if (!def.values.length) return;
    const letter = colLetter(listIndex + 1);
    const formula = `Listas!$${letter}$2:$${letter}$${def.values.length + 1}`;
    const targetIndex = HEADERS.findIndex((h) => h.key === columnKey) + 1;
    for (let r = 2; r <= MAX_ROWS; r++) {
      ws.getCell(r, targetIndex).dataValidation = {
        type: "list",
        allowBlank,
        formulae: [formula],
        showErrorMessage: true,
        errorStyle: "error",
        errorTitle: "Valor inválido",
        error: "Selecione um valor da lista. Cadastre novos valores no sistema antes de importar.",
      };
    }
  };

  addValidation("tipo", 0, false);
  addValidation("status", 1);
  addValidation("sem_documento_fiscal", 2);
  addValidation("categoria", 3);
  addValidation("centro_custo", 4);
  addValidation("conta_bancaria", 5);
  addValidation("colaborador", 6);

  // Formatos
  const idx = (k: TemplateColumnKey) => HEADERS.findIndex((h) => h.key === k) + 1;
  ws.getColumn(idx("valor")).numFmt = '#,##0.00';
  ws.getColumn(idx("data_vencimento")).numFmt = "dd/mm/yyyy";
  ws.getColumn(idx("data_pagamento")).numFmt = "dd/mm/yyyy";
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: HEADERS.length } };

  // Linha de exemplo
  const example = ws.getRow(2);
  example.getCell(idx("tipo")).value = "Despesa";
  example.getCell(idx("descricao")).value = "Aluguel do escritório";
  example.getCell(idx("valor")).value = 1500;
  example.getCell(idx("data_vencimento")).value = new Date();
  example.getCell(idx("status")).value = "Pendente";
  if (lists.categorias.length) example.getCell(idx("categoria")).value = lists.categorias[0].label;
  if (lists.centrosCusto.length) example.getCell(idx("centro_custo")).value = lists.centrosCusto[0].label;
  example.font = { italic: true, color: { argb: "FF808080" } };

  // Instruções
  help.columns = [{ width: 110 }];
  const notes = [
    "COMO PREENCHER",
    "",
    "1. Apague a linha 2 (exemplo) antes de importar.",
    "2. Campos com * são obrigatórios: Tipo, Descrição, Valor e Data de vencimento.",
    "3. As colunas Tipo, Status, Categoria, Centro de custo, Conta bancária, Colaborador e Sem documento fiscal têm lista suspensa.",
    "   Use apenas valores da lista — eles vêm do que está cadastrado no sistema para esta empresa.",
    "4. Valor: use apenas números (ex.: 1500,00). Não inclua R$.",
    "5. Datas: dd/mm/aaaa.",
    "6. A competência de cada lançamento é definida pela data de vencimento.",
    "7. Código do lançamento: use para evitar duplicidade. Códigos já existentes são marcados como duplicados na pré-visualização.",
    "",
    lists.categorias.length ? "" : "ATENÇÃO: nenhuma categoria financeira cadastrada — cadastre em Financeiro > Configurações > Categorias.",
    lists.centrosCusto.length ? "" : "ATENÇÃO: nenhum centro de custo cadastrado — cadastre em Financeiro > Configurações > Centros de custo.",
    lists.contasBancarias.length ? "" : "ATENÇÃO: nenhuma conta bancária ativa cadastrada.",
  ].filter((l) => l !== "" || true);
  notes.forEach((line, i) => {
    const cell = help.getCell(i + 1, 1);
    cell.value = line;
    if (i === 0) cell.font = { bold: true, size: 14 };
    if (line.startsWith("ATENÇÃO")) cell.font = { bold: true, color: { argb: "FFC00000" } };
  });

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export async function downloadImportTemplate(companyId: string) {
  const lists = await fetchImportLists(companyId);
  const blob = await buildImportTemplate(lists);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "modelo_lancamentos.xlsx";
  a.click();
  URL.revokeObjectURL(url);
}
