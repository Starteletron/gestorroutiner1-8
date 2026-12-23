/** Relatório oficial em PDF: Pedidos e movimentações (por contrato, mês, dia e forma de pagamento). */
import {
  REPORT_COLORS,
  brl,
  companyLine,
  dateBr,
  downloadBlob,
  slugify,
  type ReportMeta,
} from "@/lib/finance-reports-shared";
import type { PedidosReportData, PedidosReportGroup } from "@/lib/pedidos-report-data";

const M = 12;
const PAGE_W = 210;
const CONTENT_W = PAGE_W - M * 2;

type Doc = any;
type AutoTable = (doc: Doc, options: any) => void;

const drawHeader = (doc: Doc, meta: ReportMeta, title: string, subtitle: string) => {
  doc.setFillColor(...REPORT_COLORS.primaryRgb);
  doc.rect(0, 0, PAGE_W, 26, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("GestorRoutiner / Pedidos", M, 8);
  doc.setFontSize(15);
  doc.text(title, M, 15.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(companyLine(meta.company), M, 21.5);
  doc.setTextColor(...REPORT_COLORS.primaryRgb);
  doc.setFontSize(8);
  doc.text(`Gerado em ${dateBr(meta.positionDate)}`, PAGE_W - M, 8, { align: "right" });
  if (meta.filtersLabel) doc.text(meta.filtersLabel, PAGE_W - M, 13, { align: "right", maxWidth: 110 });
  doc.setTextColor(60, 60, 60);
  doc.setFontSize(8.5);
  doc.text(subtitle, M, 32, { maxWidth: CONTENT_W });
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

const groupTable = (
  doc: Doc,
  autoTable: AutoTable,
  y: number,
  title: string,
  groups: PedidosReportGroup[],
  totalLabel: string,
) => {
  y = ensureSpace(doc, y, 30);
  y = sectionTitle(doc, y, title);
  const totalCount = groups.reduce((s, g) => s + g.count, 0);
  const totalValue = groups.reduce((s, g) => s + g.total, 0);
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [["Descrição", "Pedidos", "Valor total", "Ticket médio", "% do total"]],
    body: groups.length
      ? groups.map((g) => [
          g.label,
          String(g.count),
          brl(g.total),
          brl(g.ticket),
          `${g.share.toFixed(1)}%`,
        ])
      : [["Nenhum pedido no filtro", "0", brl(0), brl(0), "0,0%"]],
    foot: [
      [
        totalLabel,
        String(totalCount),
        brl(totalValue),
        brl(totalCount ? totalValue / totalCount : 0),
        "100,0%",
      ],
    ],
    styles: { font: "helvetica", fontSize: 8, cellPadding: 1.8, textColor: [31, 41, 55] },
    headStyles: { fillColor: REPORT_COLORS.primaryRgb, textColor: 255, fontStyle: "bold", fontSize: 8 },
    footStyles: { fillColor: [238, 242, 248], textColor: REPORT_COLORS.primaryRgb, fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 78 },
      1: { halign: "right", cellWidth: 20 },
      2: { halign: "right", cellWidth: 32 },
      3: { halign: "right", cellWidth: 32 },
      4: { halign: "right", cellWidth: 24 },
    },
  });
  return (doc as any).lastAutoTable.finalY + 8;
};

/** Gera o PDF do relatório de pedidos e devolve o Blob. */
export async function buildPedidosPdfBlob(data: PedidosReportData, meta: ReportMeta): Promise<Blob> {
  const { default: jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ unit: "mm", format: "a4" });

  let y = drawHeader(
    doc,
    meta,
    "Relatório de pedidos e movimentações",
    `Movimentações de pedidos por contrato, mês, dia e forma de pagamento · ${data.periodLabel}`,
  );
  y = drawKpiCards(doc, y, [
    { label: "Pedidos", value: String(data.totals.count) },
    { label: "Valor total", value: brl(data.totals.total) },
    { label: "Ticket médio", value: brl(data.totals.ticket) },
    { label: "Itens", value: String(data.totals.items) },
  ]);

  y = groupTable(doc, autoTable, y, data.primaryTitle, data.primaryGroups, "TOTAL");
  y = groupTable(doc, autoTable, y, "Resumo por contrato", data.byContract, "TOTAL CONTRATOS");
  y = groupTable(doc, autoTable, y, "Resumo por mês", data.byMonth, "TOTAL MESES");
  y = groupTable(doc, autoTable, y, "Resumo por dia", data.byDay, "TOTAL DIAS");
  y = groupTable(doc, autoTable, y, "Resumo por forma de pagamento", data.byPayment, "TOTAL PAGAMENTOS");
  y = groupTable(doc, autoTable, y, "Resumo por status", data.byStatus, "TOTAL STATUS");
  y = groupTable(doc, autoTable, y, "Resumo por origem", data.byOrigin, "TOTAL ORIGENS");

  // Detalhamento linha a linha
  y = ensureSpace(doc, y, 30);
  y = sectionTitle(doc, y, "Movimentações detalhadas");
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [["Data", "Pedido", "Cliente", "Contrato", "Pagamento", "Status", "Itens", "Valor"]],
    body: data.rows.length
      ? data.rows.map((r) => [
          r.dateLabel,
          r.orderNumber,
          r.customerName,
          r.contractLabel,
          r.paymentLabel,
          r.statusLabel,
          String(r.itemsCount),
          brl(r.total),
        ])
      : [["—", "—", "Nenhum pedido no filtro", "—", "—", "—", "0", brl(0)]],
    foot: [
      [
        "TOTAL",
        `${data.totals.count} pedido(s)`,
        "",
        "",
        "",
        "",
        String(data.totals.items),
        brl(data.totals.total),
      ],
    ],
    styles: { font: "helvetica", fontSize: 7, cellPadding: 1.4, textColor: [31, 41, 55] },
    headStyles: { fillColor: REPORT_COLORS.primaryRgb, textColor: 255, fontStyle: "bold", fontSize: 7.5 },
    footStyles: { fillColor: [238, 242, 248], textColor: REPORT_COLORS.primaryRgb, fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 22 },
      1: { cellWidth: 20 },
      2: { cellWidth: 40 },
      3: { cellWidth: 34 },
      4: { cellWidth: 22 },
      5: { cellWidth: 18 },
      6: { halign: "right", cellWidth: 10 },
      7: { halign: "right", cellWidth: 20 },
    },
  });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(120, 120, 120);
    doc.text("GestorRoutiner · Pedidos — Relatório de movimentações", M, 291);
    doc.text(`Página ${i} de ${pages}`, PAGE_W - M, 291, { align: "right" });
  }

  return doc.output("blob");
}

/** Gera e baixa o PDF do relatório de pedidos. */
export async function downloadPedidosPdf(data: PedidosReportData, meta: ReportMeta): Promise<void> {
  const blob = await buildPedidosPdfBlob(data, meta);
  const unit = slugify(meta.unitLabel || meta.company.razao_social || "empresa");
  downloadBlob(blob, `relatorio-pedidos_${unit}_${meta.positionDate}.pdf`);
}
