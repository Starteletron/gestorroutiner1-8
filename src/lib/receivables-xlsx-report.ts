/** Relatório oficial em Excel (7 abas): Contas a Receber completo. */
import {
  brl,
  companyLine,
  dateBr,
  docLabel,
  downloadBlob,
  slugify,
  type ReportMeta,
} from "@/lib/finance-reports-shared";
import type { ReceivablesReportData } from "@/lib/receivables-report-data";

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
    cell.alignment = { vertical: "middle" };
  }
  row.height = 20;
};

const styleTotal = (ws: Ws, rowNumber: number, cols: number, moneyCols: number[]) => {
  const row = ws.getRow(rowNumber);
  for (let c = 1; c <= cols; c += 1) {
    const cell = row.getCell(c);
    cell.font = { name: "Arial", bold: true, color: { argb: "FF1F3864" }, size: 10 };
    cell.fill = SOFT_FILL;
    if (moneyCols.includes(c)) cell.numFmt = MONEY;
  }
};

const addTitle = (ws: Ws, title: string, subtitle: string, span = "H") => {
  ws.mergeCells(`A1:${span}1`);
  const t = ws.getCell("A1");
  t.value = title;
  t.font = { name: "Arial", bold: true, size: 14, color: { argb: "FF1F3864" } };
  ws.mergeCells(`A2:${span}2`);
  const s = ws.getCell("A2");
  s.value = subtitle;
  s.font = { name: "Arial", size: 9, color: { argb: "FF6B7280" } };
};

/** Aba Resumo: indicadores, faixas de vencimento e recebimentos por forma. */
const addResumoSheet = (wb: Wb, data: ReceivablesReportData, meta: ReportMeta) => {
  const ws = wb.addWorksheet("Resumo");
  ws.columns = [{ width: 34 }, { width: 22 }, { width: 22 }, { width: 22 }];
  addTitle(ws, "Relatório de contas a receber", `${companyLine(meta.company)} · ${data.filtersLabel}`, "D");
  ws.getCell("A4").value = "Posição em";
  ws.getCell("B4").value = dateBr(meta.positionDate);
  ws.getCell("A5").value = "Filtros";
  ws.getCell("B5").value = data.filtersLabel;

  ws.getCell("A7").value = "Indicador";
  ws.getCell("B7").value = "Valor";
  styleHead(ws, 7, 2);
  const kpis: [string, number | string, boolean][] = [
    ["Títulos", data.totals.titulos, false],
    ["Clientes", data.totals.clientes, false],
    ["Valor total", data.totals.valorTotal, true],
    ["Recebido", data.totals.recebido, true],
    ["Em aberto", data.totals.emAberto, true],
    ["Vencido", data.totals.vencido, true],
    ["A vencer", data.totals.aVencer, true],
  ];
  kpis.forEach(([label, value, isMoney], i) => {
    const r = ws.getRow(8 + i);
    r.getCell(1).value = label;
    r.getCell(2).value = value;
    r.getCell(1).font = { name: "Arial", size: 10 };
    r.getCell(2).font = { name: "Arial", size: 10, bold: true };
    if (isMoney) r.getCell(2).numFmt = MONEY;
  });

  const agingStart = 17;
  ws.getCell(`A${agingStart}`).value = "Faixa de vencimento";
  ws.getCell(`B${agingStart}`).value = "Títulos";
  ws.getCell(`C${agingStart}`).value = "Saldo";
  styleHead(ws, agingStart, 3);
  data.aging.forEach((a, i) => {
    const r = ws.getRow(agingStart + 1 + i);
    r.getCell(1).value = a.faixa;
    r.getCell(2).value = a.titulos;
    r.getCell(3).value = a.saldo;
    r.getCell(3).numFmt = MONEY;
  });
  const agingTotalRow = agingStart + 1 + data.aging.length;
  const tr = ws.getRow(agingTotalRow);
  tr.getCell(1).value = "Total em aberto";
  tr.getCell(2).value = data.totals.titulos;
  tr.getCell(3).value = data.totals.emAberto;
  styleTotal(ws, agingTotalRow, 3, [3]);

  const payStart = agingTotalRow + 3;
  ws.getCell(`A${payStart}`).value = "Forma de pagamento";
  ws.getCell(`B${payStart}`).value = "Pagamentos (qtd)";
  ws.getCell(`C${payStart}`).value = "Valor";
  styleHead(ws, payStart, 3);
  data.byPayment.forEach((p, i) => {
    const r = ws.getRow(payStart + 1 + i);
    r.getCell(1).value = p.forma;
    r.getCell(2).value = p.qtd;
    r.getCell(3).value = p.valor;
    r.getCell(3).numFmt = MONEY;
  });
};

/** Aba Por cliente. */
const addPorClienteSheet = (wb: Wb, data: ReceivablesReportData) => {
  const ws = wb.addWorksheet("Por cliente");
  ws.columns = [
    { header: "Cliente", key: "cliente", width: 44 },
    { header: "CPF/CNPJ", key: "doc", width: 20 },
    { header: "Títulos", key: "titulos", width: 10 },
    { header: "Próximo vencimento", key: "proximo", width: 18 },
    { header: "Vencido", key: "vencido", width: 16 },
    { header: "Valor total", key: "total", width: 16 },
    { header: "Recebido", key: "recebido", width: 16 },
    { header: "Em aberto", key: "aberto", width: 16 },
  ];
  data.clients.forEach((c) => {
    const row = ws.addRow({
      cliente: c.cliente,
      doc: docLabel(c.doc),
      titulos: c.titulos,
      proximo: c.proximoVencimento ? dateBr(c.proximoVencimento) : "—",
      vencido: c.vencido,
      total: c.valorTotal,
      recebido: c.recebido,
      aberto: c.emAberto,
    });
    row.getCell("vencido").numFmt = MONEY;
    row.getCell("total").numFmt = MONEY;
    row.getCell("recebido").numFmt = MONEY;
    row.getCell("aberto").numFmt = MONEY;
  });
  const last = ws.rowCount;
  const totalRow = ws.addRow({
    cliente: "Total",
    doc: `${data.totals.clientes} cliente(s)`,
    titulos: data.totals.titulos,
    proximo: "",
    vencido: last > 1 ? { formula: `SUM(E2:E${last})` } : 0,
    total: last > 1 ? { formula: `SUM(F2:F${last})` } : 0,
    recebido: last > 1 ? { formula: `SUM(G2:G${last})` } : 0,
    aberto: last > 1 ? { formula: `SUM(H2:H${last})` } : 0,
  });
  styleHead(ws, 1, 8);
  styleTotal(ws, totalRow.number, 8, [5, 6, 7, 8]);
};

/** Aba Por vencimento. */
const addPorVencimentoSheet = (wb: Wb, data: ReceivablesReportData) => {
  const ws = wb.addWorksheet("Por vencimento");
  ws.columns = [
    { header: "Vencimento", key: "venc", width: 13 },
    { header: "Cliente", key: "cliente", width: 40 },
    { header: "CPF/CNPJ", key: "doc", width: 20 },
    { header: "Descrição", key: "desc", width: 44 },
    { header: "Referência", key: "ref", width: 18 },
    { header: "Status", key: "status", width: 12 },
    { header: "Forma de pagamento", key: "forma", width: 20 },
    { header: "Valor", key: "valor", width: 15 },
    { header: "Recebido", key: "recebido", width: 15 },
    { header: "Em aberto", key: "aberto", width: 15 },
  ];
  data.titles.forEach((t) => {
    const row = ws.addRow({
      venc: t.vencimento ? dateBr(t.vencimento) : "—",
      cliente: t.cliente,
      doc: docLabel(t.doc),
      desc: t.descricao,
      ref: t.referencia,
      status: t.statusLabel,
      forma: t.forma,
      valor: t.valor,
      recebido: t.recebido,
      aberto: t.emAberto,
    });
    row.getCell("valor").numFmt = MONEY;
    row.getCell("recebido").numFmt = MONEY;
    row.getCell("aberto").numFmt = MONEY;
  });
  styleHead(ws, 1, 10);
};

/** Aba Títulos. */
const addTitulosSheet = (wb: Wb, data: ReceivablesReportData) => {
  const ws = wb.addWorksheet("Títulos");
  ws.columns = [
    { header: "Cliente", key: "cliente", width: 40 },
    { header: "CPF/CNPJ", key: "doc", width: 20 },
    { header: "Descrição", key: "desc", width: 44 },
    { header: "Referência", key: "ref", width: 18 },
    { header: "Vencimento", key: "venc", width: 13 },
    { header: "Status", key: "status", width: 12 },
    { header: "Forma de pagamento", key: "forma", width: 20 },
    { header: "Valor", key: "valor", width: 15 },
    { header: "Recebido", key: "recebido", width: 15 },
    { header: "Em aberto", key: "aberto", width: 15 },
  ];
  data.titles.forEach((t) => {
    const row = ws.addRow({
      cliente: t.cliente,
      doc: docLabel(t.doc),
      desc: t.descricao,
      ref: t.referencia,
      venc: t.vencimento ? dateBr(t.vencimento) : "—",
      status: t.statusLabel,
      forma: t.forma,
      valor: t.valor,
      recebido: t.recebido,
      aberto: t.emAberto,
    });
    row.getCell("valor").numFmt = MONEY;
    row.getCell("recebido").numFmt = MONEY;
    row.getCell("aberto").numFmt = MONEY;
  });
  styleHead(ws, 1, 10);
};

/** Aba Recebimentos. */
const addRecebimentosSheet = (wb: Wb, data: ReceivablesReportData) => {
  const ws = wb.addWorksheet("Recebimentos");
  ws.columns = [
    { header: "Data", key: "data", width: 13 },
    { header: "Cliente", key: "cliente", width: 40 },
    { header: "CPF/CNPJ", key: "doc", width: 20 },
    { header: "Título", key: "titulo", width: 44 },
    { header: "Forma de pagamento", key: "forma", width: 22 },
    { header: "Pago por", key: "pagoPor", width: 22 },
    { header: "Valor", key: "valor", width: 16 },
  ];
  data.receipts.forEach((r) => {
    const row = ws.addRow({
      data: dateBr(r.data),
      cliente: r.cliente,
      doc: docLabel(r.doc),
      titulo: r.titulo,
      forma: r.forma,
      pagoPor: r.pagoPor,
      valor: r.valor,
    });
    row.getCell("valor").numFmt = MONEY;
  });
  styleHead(ws, 1, 7);
};

/** Aba Adiantamentos. */
const addAdiantamentosSheet = (wb: Wb, data: ReceivablesReportData) => {
  const ws = wb.addWorksheet("Adiantamentos");
  ws.columns = [
    { header: "Cliente", key: "cliente", width: 40 },
    { header: "CPF/CNPJ", key: "doc", width: 20 },
    { header: "Data", key: "data", width: 13 },
    { header: "Forma de recebimento", key: "forma", width: 22 },
    { header: "Observação", key: "obs", width: 30 },
    { header: "Situação", key: "situacao", width: 20 },
    { header: "Valor", key: "valor", width: 16 },
    { header: "Utilizado", key: "utilizado", width: 16 },
    { header: "Saldo", key: "saldo", width: 16 },
  ];
  data.advances.forEach((a) => {
    const row = ws.addRow({
      cliente: a.cliente,
      doc: docLabel(a.doc),
      data: dateBr(a.data),
      forma: a.forma,
      obs: a.observacao,
      situacao: a.situacao,
      valor: a.valor,
      utilizado: a.utilizado,
      saldo: a.saldo,
    });
    row.getCell("valor").numFmt = MONEY;
    row.getCell("utilizado").numFmt = MONEY;
    row.getCell("saldo").numFmt = MONEY;
  });
  styleHead(ws, 1, 9);
};

/** Aba Uso dos adiantamentos. */
const addUsoAdiantamentosSheet = (wb: Wb, data: ReceivablesReportData) => {
  const ws = wb.addWorksheet("Uso dos adiantamentos");
  ws.columns = [
    { header: "Cliente", key: "cliente", width: 40 },
    { header: "Data do uso", key: "data", width: 13 },
    { header: "Título compensado", key: "titulo", width: 20 },
    { header: "Descrição", key: "desc", width: 44 },
    { header: "Adiantamento de", key: "origem", width: 30 },
    { header: "Situação", key: "situacao", width: 14 },
    { header: "Valor usado", key: "valor", width: 16 },
  ];
  data.advanceUsages.forEach((u) => {
    const row = ws.addRow({
      cliente: u.cliente,
      data: dateBr(u.dataUso),
      titulo: u.titulo,
      desc: u.descricao,
      origem: u.adiantamentoDe,
      situacao: u.situacao,
      valor: u.valor,
    });
    row.getCell("valor").numFmt = MONEY;
  });
  styleHead(ws, 1, 7);
};

/** Monta o workbook completo com as 7 abas oficiais. */
export async function buildReceivablesWorkbook(data: ReceivablesReportData, meta: ReportMeta): Promise<Wb> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "GestorRoutiner";
  wb.created = new Date();
  addResumoSheet(wb, data, meta);
  addPorClienteSheet(wb, data);
  addPorVencimentoSheet(wb, data);
  addTitulosSheet(wb, data);
  addRecebimentosSheet(wb, data);
  addAdiantamentosSheet(wb, data);
  addUsoAdiantamentosSheet(wb, data);
  return wb;
}

/** Gera e baixa o Excel do Contas a Receber (7 abas). */
export async function downloadReceivablesXlsx(data: ReceivablesReportData, meta: ReportMeta): Promise<void> {
  const wb = await buildReceivablesWorkbook(data, meta);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const unit = slugify(meta.unitLabel || meta.company.razao_social || "empresa");
  downloadBlob(blob, `contas-a-receber-completo-${meta.positionDate}_${unit}.xlsx`);
}

export const receivablesReportHelpers = { brl, slugify, downloadBlob };
