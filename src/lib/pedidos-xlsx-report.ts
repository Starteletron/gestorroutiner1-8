/** Relatório oficial em Excel: Pedidos e movimentações (resumos + detalhamento). */
import {
  companyLine,
  dateBr,
  downloadBlob,
  slugify,
  type ReportMeta,
} from "@/lib/finance-reports-shared";
import type { PedidosReportData, PedidosReportGroup } from "@/lib/pedidos-report-data";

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
    cell.alignment = { vertical: "middle", horizontal: c >= 2 ? "right" : "left" };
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
  ws.mergeCells("A1:F1");
  const t = ws.getCell("A1");
  t.value = title;
  t.font = { name: "Arial", bold: true, size: 14, color: { argb: "FF1F3864" } };
  ws.mergeCells("A2:F2");
  const s = ws.getCell("A2");
  s.value = subtitle;
  s.font = { name: "Arial", size: 9, color: { argb: "FF6B7280" } };
};

const addGroupSheet = (wb: Wb, name: string, title: string, groups: PedidosReportGroup[], subtitle: string) => {
  const ws = wb.addWorksheet(name);
  ws.columns = [
    { header: "Descrição", key: "label", width: 46 },
    { header: "Pedidos", key: "count", width: 12 },
    { header: "Valor total", key: "total", width: 18 },
    { header: "Ticket médio", key: "ticket", width: 18 },
    { header: "% do total", key: "share", width: 12 },
  ];
  addTitle(ws, title, subtitle);
  ws.getRow(4).values = ["Descrição", "Pedidos", "Valor total", "Ticket médio", "% do total"];
  styleHead(ws, 4, 5);
  groups.forEach((g) => {
    const row = ws.addRow({
      label: g.label,
      count: g.count,
      total: g.total,
      ticket: g.ticket,
      share: Number((g.share / 100).toFixed(4)),
    });
    row.getCell("total").numFmt = MONEY;
    row.getCell("ticket").numFmt = MONEY;
    row.getCell("share").numFmt = "0.0%";
  });
  const totalCount = groups.reduce((s, g) => s + g.count, 0);
  const totalValue = groups.reduce((s, g) => s + g.total, 0);
  const totalRow = ws.addRow({
    label: "TOTAL",
    count: totalCount,
    total: totalValue,
    ticket: totalCount ? totalValue / totalCount : 0,
    share: 1,
  });
  styleTotal(ws, totalRow.number, 5, 3);
  totalRow.getCell("share").numFmt = "0.0%";
  return ws;
};

/** Monta o workbook completo do relatório de pedidos. */
export async function buildPedidosWorkbook(data: PedidosReportData, meta: ReportMeta): Promise<Wb> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "GestorRoutiner";
  wb.created = new Date();
  const subtitle = `${companyLine(meta.company)} · ${data.filtersLabel}`;

  // ---- Resumo
  const resumo = wb.addWorksheet("Resumo");
  resumo.columns = [{ width: 34 }, { width: 60 }];
  addTitle(resumo, "Relatório de pedidos e movimentações", subtitle);
  resumo.getCell("A4").value = "Gerado em";
  resumo.getCell("B4").value = dateBr(meta.positionDate);
  resumo.getCell("A5").value = "Filtros";
  resumo.getCell("B5").value = data.filtersLabel;
  resumo.getCell("A7").value = "Indicador";
  resumo.getCell("B7").value = "Valor";
  styleHead(resumo, 7, 2);
  const kpis: [string, number | string][] = [
    ["Pedidos", data.totals.count],
    ["Valor total", data.totals.total],
    ["Ticket médio", data.totals.ticket],
    ["Itens", data.totals.items],
  ];
  kpis.forEach(([label, value], i) => {
    const r = resumo.getRow(8 + i);
    r.getCell(1).value = label;
    r.getCell(2).value = value;
    r.getCell(1).font = { name: "Arial", size: 10 };
    r.getCell(2).font = { name: "Arial", size: 10, bold: true };
    if (typeof value === "number" && (label === "Valor total" || label === "Ticket médio")) {
      r.getCell(2).numFmt = MONEY;
    }
  });

  addGroupSheet(wb, "Por contrato", "Resumo por contrato", data.byContract, subtitle);
  addGroupSheet(wb, "Por mês", "Resumo por mês", data.byMonth, subtitle);
  addGroupSheet(wb, "Por dia", "Resumo por dia", data.byDay, subtitle);
  addGroupSheet(wb, "Por pagamento", "Resumo por forma de pagamento", data.byPayment, subtitle);
  addGroupSheet(wb, "Por status", "Resumo por status", data.byStatus, subtitle);
  addGroupSheet(wb, "Por origem", "Resumo por origem", data.byOrigin, subtitle);
  addGroupSheet(wb, "Por cliente", "Resumo por cliente", data.byCustomer, subtitle);

  // ---- Movimentações detalhadas
  const det = wb.addWorksheet("Movimentações");
  det.columns = [
    { header: "Data", key: "date", width: 18 },
    { header: "Pedido", key: "order", width: 16 },
    { header: "Origem", key: "origin", width: 16 },
    { header: "Cliente", key: "customer", width: 40 },
    { header: "CPF/CNPJ", key: "doc", width: 20 },
    { header: "Contrato", key: "contract", width: 40 },
    { header: "Forma de pagamento", key: "payment", width: 22 },
    { header: "Status", key: "status", width: 16 },
    { header: "Nota fiscal", key: "invoice", width: 16 },
    { header: "Itens", key: "items", width: 10 },
    { header: "Valor", key: "total", width: 18 },
  ];
  addTitle(det, "Movimentações detalhadas", subtitle);
  det.getRow(4).values = [
    "Data",
    "Pedido",
    "Origem",
    "Cliente",
    "CPF/CNPJ",
    "Contrato",
    "Forma de pagamento",
    "Status",
    "Nota fiscal",
    "Itens",
    "Valor",
  ];
  styleHead(det, 4, 11);
  data.rows.forEach((r) => {
    const row = det.addRow({
      date: r.dateLabel,
      order: r.orderNumber,
      origin: r.originLabel,
      customer: r.customerName,
      doc: r.customerDoc,
      contract: r.contractLabel,
      payment: r.paymentLabel,
      status: r.statusLabel,
      invoice: r.invoiceNumber || "—",
      items: r.itemsCount,
      total: r.total,
    });
    row.getCell("total").numFmt = MONEY;
  });
  const totalRow = det.addRow({
    date: "TOTAL",
    order: `${data.totals.count} pedido(s)`,
    origin: "",
    customer: "",
    doc: "",
    contract: "",
    payment: "",
    status: "",
    invoice: "",
    items: data.totals.items,
    total: data.totals.total,
  });
  styleTotal(det, totalRow.number, 11, 11);

  return wb;
}

/** Gera o Blob do Excel do relatório de pedidos. */
export async function buildPedidosXlsxBlob(data: PedidosReportData, meta: ReportMeta): Promise<Blob> {
  const wb = await buildPedidosWorkbook(data, meta);
  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

/** Gera e baixa o Excel do relatório de pedidos. */
export async function downloadPedidosXlsx(data: PedidosReportData, meta: ReportMeta): Promise<void> {
  const blob = await buildPedidosXlsxBlob(data, meta);
  const unit = slugify(meta.unitLabel || meta.company.razao_social || "empresa");
  downloadBlob(blob, `relatorio-pedidos_${unit}_${meta.positionDate}.xlsx`);
}
