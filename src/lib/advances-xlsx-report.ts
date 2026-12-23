/** Relatório oficial em Excel (4 abas): Adiantamentos por cliente. */
import {
  REPORT_COLORS,
  brl,
  companyLine,
  dateBr,
  docLabel,
  downloadBlob,
  slugify,
  type ReportMeta,
} from "@/lib/finance-reports-shared";
import { advancePaymentLabel, type AdvancesReportData } from "@/lib/advances-report-data";

const MONEY = 'R$ #,##0.00;(R$ #,##0.00);"-"';
const HEAD_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FF1F3864" } };
const SOFT_FILL = { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: "FFEEF2F8" } };

type Wb = any;
type Ws = any;

const styleHead = (ws: Ws, rowNumber: number, cols: number) => {
  const row = ws.getRow(rowNumber);
  for (let c = 1; c <= cols; c += 1) {
    const cell = row.getCell(c);
    cell.font = { name: "Arial", bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = HEAD_FILL;
    cell.alignment = { vertical: "middle", horizontal: c >= 3 ? "right" : "left" };
  }
  row.height = 20;
};

const styleTotal = (ws: Ws, rowNumber: number, cols: number, moneyFrom: number) => {
  const row = ws.getRow(rowNumber);
  for (let c = 1; c <= cols; c += 1) {
    const cell = row.getCell(c);
    cell.font = { name: "Arial", bold: true, color: { argb: "FF1F3864" }, size: 10 };
    cell.fill = SOFT_FILL;
    if (c >= moneyFrom) cell.numFmt = MONEY;
  }
};

const addTitle = (ws: Ws, title: string, subtitle: string) => {
  ws.mergeCells("A1:H1");
  const t = ws.getCell("A1");
  t.value = title;
  t.font = { name: "Arial", bold: true, size: 14, color: { argb: "FF1F3864" } };
  ws.mergeCells("A2:H2");
  const s = ws.getCell("A2");
  s.value = subtitle;
  s.font = { name: "Arial", size: 9, color: { argb: "FF6B7280" } };
};

/** Monta o workbook com as 4 abas oficiais. */
export async function buildAdvancesWorkbook(data: AdvancesReportData, meta: ReportMeta): Promise<Wb> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "GestorRoutiner";
  wb.created = new Date();
  const title = data.filters.includeReversed
    ? "Adiantamentos por cliente (com estornos)"
    : "Adiantamentos por cliente (sem estornos)";

  // ---- Aba Resumo
  const resumo = wb.addWorksheet("Resumo");
  resumo.columns = [{ width: 34 }, { width: 46 }];
  addTitle(resumo, title, `${companyLine(meta.company)} · ${data.filtersLabel}`);
  resumo.getCell("A4").value = "Gerado em";
  resumo.getCell("B4").value = dateBr(meta.positionDate);
  resumo.getCell("A5").value = "Filtros";
  resumo.getCell("B5").value = data.filtersLabel;
  resumo.getCell("A7").value = "Indicador";
  resumo.getCell("B7").value = "Valor";
  styleHead(resumo, 7, 2);
  const kpis: [string, number | string][] = [
    ["Clientes", data.totals.clientes],
    ["Total recebido", data.totals.recebido],
    ["Total usado", data.totals.usado],
    ["Saldo", data.totals.saldo],
  ];
  kpis.forEach(([label, value], i) => {
    const r = resumo.getRow(8 + i);
    r.getCell(1).value = label;
    r.getCell(2).value = value;
    r.getCell(1).font = { name: "Arial", size: 10 };
    r.getCell(2).font = { name: "Arial", size: 10, bold: true };
    if (typeof value === "number" && label !== "Clientes") r.getCell(2).numFmt = MONEY;
  });

  // ---- Aba Por cliente
  const porCliente = wb.addWorksheet("Por cliente");
  porCliente.columns = [
    { header: "Cliente", key: "cliente", width: 46 },
    { header: "CPF/CNPJ", key: "doc", width: 20 },
    { header: "Recebido", key: "recebido", width: 18 },
    { header: "Usado", key: "usado", width: 18 },
    { header: "Saldo", key: "saldo", width: 18 },
  ];
  data.customers.forEach((c) => {
    const row = porCliente.addRow({
      cliente: c.clienteNome,
      doc: docLabel(c.clienteDoc),
      recebido: c.recebido,
      usado: c.usado,
      saldo: c.saldo,
    });
    row.getCell("recebido").numFmt = MONEY;
    row.getCell("usado").numFmt = MONEY;
    row.getCell("saldo").numFmt = MONEY;
  });
  const lastCliente = porCliente.rowCount;
  const totalRow = porCliente.addRow({
    cliente: "Total",
    doc: `${data.totals.clientes} cliente(s)`,
    recebido: lastCliente > 1 ? { formula: `SUM(C2:C${lastCliente})` } : 0,
    usado: lastCliente > 1 ? { formula: `SUM(D2:D${lastCliente})` } : 0,
    saldo: lastCliente > 1 ? { formula: `SUM(E2:E${lastCliente})` } : 0,
  });
  styleHead(porCliente, 1, 5);
  styleTotal(porCliente, totalRow.number, 5, 3);

  return wb;
}

/** Completa as abas Recebidos e Uso por nota e devolve o Blob final. */
export async function buildAdvancesXlsxBlob(data: AdvancesReportData, meta: ReportMeta): Promise<Blob> {
  const wb = await buildAdvancesWorkbook(data, meta);

  // ---- Aba Recebidos
  const recebidos = wb.addWorksheet("Recebidos");
  recebidos.columns = [
    { header: "Cliente", key: "cliente", width: 42 },
    { header: "CPF/CNPJ", key: "doc", width: 20 },
    { header: "Data", key: "data", width: 13 },
    { header: "Forma de recebimento", key: "forma", width: 22 },
    { header: "Observação", key: "obs", width: 34 },
    { header: "Valor", key: "valor", width: 16 },
    { header: "Usado", key: "usado", width: 16 },
    { header: "Saldo", key: "saldo", width: 16 },
  ];
  data.customers.forEach((c) => {
    c.advances.forEach((r) => {
      const row = recebidos.addRow({
        cliente: c.clienteNome,
        doc: docLabel(c.clienteDoc),
        data: dateBr(r.advance.data_recebimento),
        forma: advancePaymentLabel(r.advance.forma_pagamento),
        obs: r.advance.observacao || "",
        valor: Number(r.advance.valor) || 0,
        usado: r.usado,
        saldo: r.saldo,
      });
      row.getCell("valor").numFmt = MONEY;
      row.getCell("usado").numFmt = MONEY;
      row.getCell("saldo").numFmt = MONEY;
    });
  });
  styleHead(recebidos, 1, 8);

  // ---- Aba Uso por nota
  const usos = wb.addWorksheet("Uso por nota");
  usos.columns = [
    { header: "Cliente", key: "cliente", width: 42 },
    { header: "CPF/CNPJ", key: "doc", width: 20 },
    { header: "Nota", key: "nota", width: 22 },
    { header: "Emissão", key: "emissao", width: 13 },
    { header: "Valor da nota", key: "valorNota", width: 16 },
    { header: "Data do uso", key: "dataUso", width: 13 },
    { header: "Origem (adiantamento de)", key: "origem", width: 52 },
    { header: "Valor usado", key: "valorUsado", width: 16 },
  ];
  data.customers.forEach((c) => {
    c.usos.forEach((u) => {
      const row = usos.addRow({
        cliente: c.clienteNome,
        doc: docLabel(c.clienteDoc),
        nota: u.nota,
        emissao: dateBr(u.emissao),
        valorNota: u.valorNota,
        dataUso: dateBr(u.dataUso),
        origem: u.origemTexto,
        valorUsado: u.valorUsado,
      });
      row.getCell("valorNota").numFmt = MONEY;
      row.getCell("valorUsado").numFmt = MONEY;
    });
  });
  styleHead(usos, 1, 8);

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

/** Gera e baixa o Excel de Adiantamentos por cliente. */
export async function downloadAdvancesXlsx(data: AdvancesReportData, meta: ReportMeta): Promise<void> {
  const blob = await buildAdvancesXlsxBlob(data, meta);
  const unit = slugify(meta.unitLabel || meta.company.razao_social || "empresa");
  downloadBlob(blob, `adiantamentos-por-cliente_${unit}_${meta.positionDate}.xlsx`);
}

export const advancesReportMoney = brl;
export const advancesReportColors = REPORT_COLORS;
