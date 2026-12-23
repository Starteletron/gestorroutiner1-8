/** Relatório oficial em PDF: Adiantamentos por cliente (sem estornos por padrão). */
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

const M = 14; // margem (mm)
const PAGE_W = 210;
const CONTENT_W = PAGE_W - M * 2;

type Doc = any;

const drawHeader = (doc: Doc, meta: ReportMeta, title: string, subtitle: string) => {
  doc.setFillColor(...REPORT_COLORS.primaryRgb);
  doc.rect(0, 0, PAGE_W, 26, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("GestorRoutiner / Financeiro", M, 8);
  doc.setFontSize(15);
  doc.text(title, M, 15.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(companyLine(meta.company), M, 21.5);
  doc.setTextColor(...REPORT_COLORS.primaryRgb);
  doc.setFontSize(8);
  doc.text(`Gerado em ${dateBr(meta.positionDate)}`, PAGE_W - M, 8, { align: "right" });
  if (meta.filtersLabel) doc.text(meta.filtersLabel, PAGE_W - M, 13, { align: "right", maxWidth: 95 });
  doc.setTextColor(60, 60, 60);
  doc.setFontSize(8.5);
  doc.text(subtitle, M, 32);
  return 37;
};

const drawKpiCards = (doc: Doc, y: number, cards: { label: string; value: string }[]) => {
  const gap = 3;
  const w = (CONTENT_W - gap * (cards.length - 1)) / cards.length;
  cards.forEach((c, i) => {
    const x = M + i * (w + gap);
    doc.setDrawColor(209, 213, 219);
    doc.setFillColor(238, 242, 248);
    doc.roundedRect(x, y, w, 15, 1.5, 1.5, "FD");
    doc.setTextColor(...REPORT_COLORS.primaryRgb);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.5);
    doc.text(c.label.toUpperCase(), x + 2.5, y + 5);
    doc.setFontSize(10.5);
    doc.text(c.value, x + 2.5, y + 11.5);
  });
  return y + 20;
};

const sectionTitle = (doc: Doc, y: number, text: string) => {
  doc.setTextColor(...REPORT_COLORS.primaryRgb);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text(text, M, y);
  doc.setDrawColor(...REPORT_COLORS.primaryRgb);
  doc.setLineWidth(0.4);
  doc.line(M, y + 1.5, PAGE_W - M, y + 1.5);
  return y + 5;
};

const ensureSpace = (doc: Doc, y: number, needed: number) => {
  if (y + needed > 285) {
    doc.addPage();
    return 16;
  }
  return y;
};

/** Gera o PDF de Adiantamentos por cliente e devolve o Blob. */
export async function buildAdvancesPdfBlob(data: AdvancesReportData, meta: ReportMeta): Promise<Blob> {
  const { default: jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const title = data.filters.includeReversed
    ? "Adiantamentos por cliente (com estornos)"
    : "Adiantamentos por cliente (sem estornos)";

  let y = drawHeader(doc, meta, title, `Adiantamentos recebidos e compensações por cliente · ${data.filtersLabel}`);
  y = drawKpiCards(doc, y, [
    { label: "Clientes", value: String(data.totals.clientes) },
    { label: "Total recebido", value: brl(data.totals.recebido) },
    { label: "Total usado", value: brl(data.totals.usado) },
    { label: "Saldo", value: brl(data.totals.saldo) },
  ]);

  y = sectionTitle(doc, y, "Resumo por cliente");
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [["Cliente", "CPF/CNPJ", "Recebido", "Usado", "Saldo"]],
    body: data.customers.map((c) => [
      c.clienteNome,
      docLabel(c.clienteDoc),
      brl(c.recebido),
      brl(c.usado),
      brl(c.saldo),
    ]),
    foot: [[
      "TOTAL GERAL",
      `${data.totals.clientes} cliente(s)`,
      brl(data.totals.recebido),
      brl(data.totals.usado),
      brl(data.totals.saldo),
    ]],
    styles: { font: "helvetica", fontSize: 8, cellPadding: 1.8, textColor: [31, 41, 55] },
    headStyles: { fillColor: REPORT_COLORS.primaryRgb, textColor: 255, fontStyle: "bold", fontSize: 8 },
    footStyles: { fillColor: [238, 242, 248], textColor: REPORT_COLORS.primaryRgb, fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 62 },
      1: { cellWidth: 34 },
      2: { halign: "right", cellWidth: 30 },
      3: { halign: "right", cellWidth: 30 },
      4: { halign: "right", cellWidth: 26 },
    },
    didParseCell: (d: any) => {
      if (d.section === "body" && d.column.index >= 2) d.cell.styles.halign = "right";
    },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  for (const c of data.customers) {
    y = ensureSpace(doc, y, 40);
    doc.setTextColor(...REPORT_COLORS.primaryRgb);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(`${c.clienteNome} · ${docLabel(c.clienteDoc)}`, M, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(90, 90, 90);
    doc.text(
      `Adiantamentos recebidos — total ${brl(c.recebido)} · usado ${brl(c.usado)} · saldo ${brl(c.saldo)}`,
      M,
      y + 4.5,
    );
    y += 8;

    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      head: [["Data", "Forma de recebimento", "Observação", "Valor", "Usado", "Saldo"]],
      body: c.advances.map((r) => [
        dateBr(r.advance.data_recebimento),
        advancePaymentLabel(r.advance.forma_pagamento),
        r.advance.observacao || "—",
        brl(r.advance.valor),
        brl(r.usado),
        brl(r.saldo),
      ]),
      foot: [["TOTAL RECEBIDO", "", "", brl(c.recebido), brl(c.usado), brl(c.saldo)]],
      styles: { font: "helvetica", fontSize: 7.5, cellPadding: 1.5, textColor: [31, 41, 55] },
      headStyles: { fillColor: [238, 242, 248], textColor: REPORT_COLORS.primaryRgb, fontStyle: "bold" },
      footStyles: { fillColor: [238, 242, 248], textColor: REPORT_COLORS.primaryRgb, fontStyle: "bold" },
      columnStyles: {
        0: { cellWidth: 20 },
        1: { cellWidth: 32 },
        2: { cellWidth: 58 },
        3: { halign: "right", cellWidth: 24 },
        4: { halign: "right", cellWidth: 24 },
        5: { halign: "right", cellWidth: 24 },
      },
    });
    y = (doc as any).lastAutoTable.finalY + 5;

    y = ensureSpace(doc, y, 30);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...REPORT_COLORS.primaryRgb);
    doc.text("Como foi usado por nota", M, y);
    y += 2.5;

    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      head: [["Nota", "Emissão", "Valor da nota", "Data do uso", "Origem (adiantamento de)", "Valor usado"]],
      body: c.usos.length
        ? c.usos.map((u) => [
            u.nota,
            dateBr(u.emissao),
            brl(u.valorNota),
            dateBr(u.dataUso),
            u.origemTexto,
            brl(u.valorUsado),
          ])
        : [["—", "—", "—", "—", "Nenhuma compensação registrada", brl(0)]],
      foot: [["TOTAL USADO", "", "", "", "", brl(c.usado)]],
      styles: { font: "helvetica", fontSize: 7.5, cellPadding: 1.5, textColor: [31, 41, 55] },
      headStyles: { fillColor: [238, 242, 248], textColor: REPORT_COLORS.primaryRgb, fontStyle: "bold" },
      footStyles: { fillColor: [238, 242, 248], textColor: REPORT_COLORS.primaryRgb, fontStyle: "bold" },
      columnStyles: {
        0: { cellWidth: 26 },
        1: { cellWidth: 18 },
        2: { halign: "right", cellWidth: 24 },
        3: { cellWidth: 20 },
        4: { cellWidth: 60 },
        5: { halign: "right", cellWidth: 24 },
      },
    });
    y = (doc as any).lastAutoTable.finalY + 9;
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(120, 120, 120);
    doc.text("GestorRoutiner · Financeiro — Adiantamentos por cliente", M, 291);
    doc.text(`Página ${i} de ${pages}`, PAGE_W - M, 291, { align: "right" });
  }

  return doc.output("blob");
}

/** Gera e baixa o PDF de Adiantamentos por cliente. */
export async function downloadAdvancesPdf(data: AdvancesReportData, meta: ReportMeta): Promise<void> {
  const blob = await buildAdvancesPdfBlob(data, meta);
  const unit = slugify(meta.unitLabel || meta.company.razao_social || "empresa");
  downloadBlob(blob, `adiantamentos-por-cliente_${unit}_${meta.positionDate}.pdf`);
}
