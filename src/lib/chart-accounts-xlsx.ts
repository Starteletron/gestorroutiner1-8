import type ExcelJS from "exceljs";

export interface ChartAccountRow {
  codigo: string;
  descricao: string;
  nivel: number;
  grupo: string;
  subgrupo: string | null;
  tipo: string;
  natureza: string;
  aceita_imobilizado: boolean;
  ativo: boolean;
  observacoes: string | null;
}

export interface ChartLinkRow {
  origem: string;
  nome: string;
  conta: string;
}

export interface ChartAssetRow {
  descricao: string;
  fornecedor: string | null;
  numero_nota: string | null;
  data_aquisicao: string | null;
  quantidade: number;
  valor_total: number;
  conta: string;
  conta_depreciacao: string;
}

const GRUPO_LABEL: Record<string, string> = {
  ativo: "Ativo",
  passivo: "Passivo",
  patrimonio_liquido: "Patrimônio Líquido",
  receita: "Receita",
  custo: "Custo",
  despesa: "Despesa",
};

export const grupoLabel = (g: string) => GRUPO_LABEL[g] ?? g;

const styleHeader = (sheet: ExcelJS.Worksheet) => {
  const header = sheet.getRow(1);
  header.font = { name: "Arial", bold: true, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F3864" } };
  header.alignment = { vertical: "middle" };
  header.height = 20;
};

export async function generateChartAccountsWorkbook(params: {
  companyName: string;
  accounts: ChartAccountRow[];
  links: ChartLinkRow[];
  assets: ChartAssetRow[];
}): Promise<Blob> {
  const { default: ExcelJS } = await import("exceljs");
  const { companyName, accounts, links, assets } = params;
  const wb = new ExcelJS.Workbook();
  wb.creator = "GestorRoutiner";
  wb.created = new Date();

  // ---- Plano de Contas
  const plano = wb.addWorksheet("Plano de Contas");
  plano.columns = [
    { header: "Código", key: "codigo", width: 18 },
    { header: "Descrição", key: "descricao", width: 46 },
    { header: "Nível", key: "nivel", width: 8 },
    { header: "Grupo", key: "grupo", width: 20 },
    { header: "Subgrupo", key: "subgrupo", width: 18 },
    { header: "Tipo", key: "tipo", width: 14 },
    { header: "Natureza", key: "natureza", width: 14 },
    { header: "Aceita Imobilizado", key: "imob", width: 18 },
    { header: "Situação", key: "situacao", width: 12 },
    { header: "Observações", key: "obs", width: 40 },
  ];
  accounts.forEach((a) => {
    const row = plano.addRow({
      codigo: a.codigo,
      descricao: `${"    ".repeat(Math.max(0, a.nivel - 1))}${a.descricao}`,
      nivel: a.nivel,
      grupo: grupoLabel(a.grupo),
      subgrupo: a.subgrupo ?? "-",
      tipo: a.tipo === "sintetica" ? "Sintética" : "Analítica",
      natureza: a.natureza === "credora" ? "Credora" : "Devedora",
      imob: a.aceita_imobilizado ? "Sim" : "-",
      situacao: a.ativo ? "Ativa" : "Inativa",
      obs: a.observacoes ?? "",
    });
    row.font = { name: "Arial", bold: a.tipo === "sintetica" };
  });
  styleHeader(plano);
  plano.views = [{ state: "frozen", ySplit: 1 }];
  plano.autoFilter = { from: "A1", to: "J1" };

  // ---- Vínculos
  const vinc = wb.addWorksheet("Vínculos");
  vinc.columns = [
    { header: "Origem", key: "origem", width: 24 },
    { header: "Item", key: "nome", width: 46 },
    { header: "Conta Contábil", key: "conta", width: 50 },
  ];
  links.forEach((l) => {
    const r = vinc.addRow(l);
    r.font = { name: "Arial" };
  });
  styleHeader(vinc);

  // ---- Imobilizado
  const imob = wb.addWorksheet("Imobilizado");
  imob.columns = [
    { header: "Bem", key: "descricao", width: 42 },
    { header: "Fornecedor", key: "fornecedor", width: 28 },
    { header: "Nota", key: "numero_nota", width: 14 },
    { header: "Aquisição", key: "data_aquisicao", width: 14 },
    { header: "Qtd", key: "quantidade", width: 10 },
    { header: "Valor Total", key: "valor_total", width: 16 },
    { header: "Conta Contábil", key: "conta", width: 46 },
    { header: "Conta de Depreciação", key: "conta_depreciacao", width: 46 },
  ];
  assets.forEach((a) => {
    const r = imob.addRow({
      ...a,
      fornecedor: a.fornecedor ?? "-",
      numero_nota: a.numero_nota ?? "-",
      data_aquisicao: a.data_aquisicao
        ? new Date(`${a.data_aquisicao}T00:00:00`).toLocaleDateString("pt-BR")
        : "-",
    });
    r.font = { name: "Arial" };
    r.getCell("valor_total").numFmt = "R$ #,##0.00;(R$ #,##0.00);-";
  });
  if (assets.length) {
    const totalRow = imob.addRow({
      descricao: "TOTAL",
      valor_total: { formula: `SUM(F2:F${assets.length + 1})` } as ExcelJS.CellFormulaValue,
    });
    totalRow.font = { name: "Arial", bold: true };
    totalRow.getCell("valor_total").numFmt = "R$ #,##0.00;(R$ #,##0.00);-";
  }
  styleHeader(imob);

  // ---- Capa/Info
  const info = wb.addWorksheet("Informações");
  info.columns = [
    { header: "Campo", key: "campo", width: 28 },
    { header: "Valor", key: "valor", width: 60 },
  ];
  info.addRow({ campo: "Empresa", valor: companyName });
  info.addRow({ campo: "Gerado em", valor: new Date().toLocaleString("pt-BR") });
  info.addRow({ campo: "Total de contas", valor: accounts.length });
  info.addRow({ campo: "Contas analíticas", valor: accounts.filter((a) => a.tipo === "analitica").length });
  info.addRow({ campo: "Vínculos", valor: links.length });
  info.addRow({ campo: "Bens do imobilizado", valor: assets.length });
  info.eachRow((r) => (r.font = { name: "Arial" }));
  styleHeader(info);

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
