/** Relatório oficial em PDF: Contas a Receber completo (títulos por cliente). */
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
import type { ReceivablesReportData, ReportTitleRow } from "@/lib/receivables-report-data";

const M = 12;
const PAGE_W = 210;

type Doc = any;

const header = (doc: Doc, meta: ReportMeta, data: ReceivablesReportData) => {
  doc.setFillColor(...REPORT_COLORS.primaryRgb);
  doc.rect(0, 0, PAGE_W, 26, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("GestorRoutiner / Financeiro", M, 8);
  doc.setFontSize(15);
  doc.text("Relatório de contas a receber", M, 15.5);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.text(`${companyLine(meta.company)} · Títulos por cliente`, M, 21.5);
  doc.setFontSize(8);
  doc.text(`Posição em ${dateBr(meta.positionDate)}`, PAGE_W - M, 8, { align: "right" });
  doc.text(data.filtersLabel, PAGE_W - M, 13, { align: "right", maxWidth: 100 });
  return 33;
};

const kpiCards = (doc: Doc, y: number, data: ReceivablesReportData) => {
  const cards = [
    { label: "Títulos", value: String(data.totals.titulos) },
    { label: "Clientes", value: String(data.totals.clientes) },
    { label: "Valor total", value: brl(data.totals.valorTotal) },
    { label: "Recebido", value: brl(data.totals.recebido) },
    { label: "Em aberto", value: brl(data.totals.emAberto) },
    { label: "Vencido", value: brl(data.totals.vencido) },
    { label: "A vencer", value: brl(data.totals.aVencer) },
  ];
  const gap = 2;
  const w = (PAGE_W - M * 2 - gap * (cards.length - 1)) / cards.length;
  cards.forEach((c, i) => {
    const x = M + i * (w + gap);
    doc.setFillColor(238, 242, 248);
    doc.setDrawColor(209, 213, 219);
    doc.roundedRect(x, y, w, 14, 1.2, 1.2, "FD");
    doc.setTextColor(...REPORT_COLORS.primaryRgb);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(5.8);
    doc.text(c.label.toUpperCase(), x + 1.8, y + 4.5);
    doc.setFontSize(8.2);
    doc.text(c.value, x + 1.8, y + 10.5);
  });
  return y + 19;
};

const sectionTitle = (doc: Doc, y: number, text: string) => {
  doc.setTextColor(...REPORT_COLORS.primaryRgb);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(text, M, y);
  doc.setDrawColor(...REPORT_COLORS.primaryRgb);
  doc.setLineWidth(0.4);
  doc.line(M, y + 1.5, PAGE_W - M, y + 1.5);
  return y + 5;
};

const baseStyles = {
  font: "helvetica",
  fontSize: 7.5,
  cellPadding: 1.5,
  textColor: [31, 41, 55] as [number, number, number],
};
const headStyles = {
  fillColor: REPORT_COLORS.primaryRgb,
  textColor: 255,
  fontStyle: "bold" as const,
  fontSize: 7.5,
};
const footStyles = {
  fillColor: [238, 242, 248] as [number, number, number],
  textColor: REPORT_COLORS.primaryRgb,
  fontStyle: "bold" as const,
};

/** Gera o PDF do Contas a Receber e devolve o Blob. */
export async function buildReceivablesPdfBlob(data: ReceivablesReportData, meta: ReportMeta): Promise<Blob> {
  const { default: jsPDF } = await import("jspdf");
  const { default: autoTable } = await import("jspdf-autotable");
  const doc = new jsPDF({ unit: "mm", format: "a4" });

  let y = header(doc, meta, data);
  y = kpiCards(doc, y, data);

  y = sectionTitle(doc, y, "Faixa de vencimento (em aberto)");
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [["Faixa", "Títulos", "Saldo"]],
    body: data.aging.map((a) => [a.faixa, String(a.titulos), brl(a.saldo)]),
    foot: [["Total em aberto", String(data.totals.titulos), brl(data.totals.emAberto)]],
    styles: baseStyles,
    headStyles,
    footStyles,
    columnStyles: { 0: { cellWidth: 90 }, 1: { halign: "center", cellWidth: 30 }, 2: { halign: "right", cellWidth: 54 } },
  });
  y = (doc as any).lastAutoTable.finalY + 7;

  y = sectionTitle(doc, y, "Recebimentos por forma de pagamento");
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [["Forma de pagamento", "Pagamentos (qtd)", "Valor"]],
    body: data.byPayment.length
      ? data.byPayment.map((p) => [p.forma, String(p.qtd), brl(p.valor)])
      : [["Nenhum recebimento no período", "0", brl(0)]],
    styles: baseStyles,
    headStyles,
    columnStyles: { 0: { cellWidth: 90 }, 1: { halign: "center", cellWidth: 30 }, 2: { halign: "right", cellWidth: 54 } },
  });
  y = (doc as any).lastAutoTable.finalY + 8;

  // ---- Detalhamento por cliente
  const byClient = new Map<string, ReportTitleRow[]>();
  data.titles.forEach((t) => {
    const key = `${t.cliente}|${t.doc || ""}`;
    const list = byClient.get(key) || [];
    list.push(t);
    byClient.set(key, list);
  });

  for (const [key, list] of byClient) {
    if (y > 250) {
      doc.addPage();
      y = 16;
    }
    const first = list[0];
    if (!first) continue;
    const totalCliente = list.reduce((s, t) => s + t.valor, 0);
    const abertoCliente = list.reduce((s, t) => s + t.emAberto, 0);
    doc.setTextColor(...REPORT_COLORS.primaryRgb);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.text(`${first.cliente} · ${docLabel(first.doc)}`, M, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(90, 90, 90);
    doc.text(
      `${list.length} título(s) · total ${brl(totalCliente)} · em aberto ${brl(abertoCliente)}`,
      M,
      y + 4,
    );
    y += 6.5;

    autoTable(doc, {
      startY: y,
      margin: { left: M, right: M },
      head: [["Vencimento", "Descrição", "Referência", "Status", "Forma de pagamento", "Valor", "Recebido", "Em aberto"]],
      body: list.map((t) => [
        t.vencimento ? dateBr(t.vencimento) : "—",
        t.descricao,
        t.referencia,
        t.statusLabel,
        t.forma,
        brl(t.valor),
        brl(t.recebido),
        brl(t.emAberto),
      ]),
      styles: baseStyles,
      headStyles,
      columnStyles: {
        0: { cellWidth: 18 },
        1: { cellWidth: 46 },
        2: { cellWidth: 20 },
        3: { cellWidth: 16 },
        4: { cellWidth: 24 },
        5: { halign: "right", cellWidth: 20 },
        6: { halign: "right", cellWidth: 20 },
        7: { halign: "right", cellWidth: 22 },
      },
      didParseCell: (d: any) => {
        if (d.section !== "body") return;
        if (d.column.index === 3) {
          const v = String(d.cell.raw || "");
          if (v === "Atrasada") d.cell.styles.textColor = [185, 28, 28];
          else if (v === "Recebida") d.cell.styles.textColor = [4, 120, 87];
          else if (v === "Parcial") d.cell.styles.textColor = [180, 83, 9];
        }
      },
    });
    y = (doc as any).lastAutoTable.finalY + 8;
    void key;
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(120, 120, 120);
    doc.text("GestorRoutiner · Financeiro — Relatório de contas a receber", M, 291);
    doc.text(`Página ${i} de ${pages}`, PAGE_W - M, 291, { align: "right" });
  }

  return doc.output("blob");
}

/** Gera e baixa o PDF do Contas a Receber. */
export async function downloadReceivablesPdf(data: ReceivablesReportData, meta: ReportMeta): Promise<void> {
  const blob = await buildReceivablesPdfBlob(data, meta);
  const unit = slugify(meta.unitLabel || meta.company.razao_social || "empresa");
  downloadBlob(blob, `contas-a-receber-completo-${meta.positionDate}_${unit}.pdf`);
}
