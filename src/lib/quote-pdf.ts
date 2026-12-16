import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatMoney, formatUnitLabel, QUOTE_STATUS_LABELS, type QuoteStatus } from "@/lib/quotes";
import {
  quoteItemNetTotal,
  quoteItemNetUnitPrice,
  quotePdfTotals,
  quoteUnitGroups,
  type QuotePdfTotals,
} from "@/lib/quote-pdf-rules";

export interface QuotePdfSettings {
  logo_url?: string | null;
  primary_color?: string | null;
  template?: "simples" | "completo" | string;
  show_stock_origin?: boolean;
  show_bank_data?: boolean;
  show_signature?: boolean;
  bank_data?: string | null;
  footer_text?: string | null;
  commercial_terms?: string | null;
  warranty_text?: string | null;
  default_notes?: string | null;
}

export interface QuotePdfCompany {
  razao_social?: string | null;
  nome_fantasia?: string | null;
  cnpj?: string | null;
  inscricao_estadual?: string | null;
  endereco?: string | null;
  telefone?: string | null;
  email?: string | null;
  site?: string | null;
}

export interface QuotePdfData {
  quote: any;
  items: any[];
  company: QuotePdfCompany;
  settings: QuotePdfSettings;
  productCodes?: Record<string, string>;
  groupByUnit?: boolean;
  /** Unidade escolhida para um PDF desmembrado; os totais usam só seus itens. */
  selectedUnit?: string | null;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = (hex || "#1e3a5f").replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function fmtDate(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value.length <= 10 ? `${value}T12:00:00` : value);
  return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
}

async function loadImage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** Gera o PDF da cotação e devolve o documento jsPDF. */
export async function buildQuotePdf(data: QuotePdfData): Promise<jsPDF> {
  const { quote, items, company, settings, productCodes } = data;
  const simple = settings.template === "simples";
  const [r, g, b] = hexToRgb(settings.primary_color || "#1e3a5f");

  const itemCode = (it: any) =>
    it.sku ||
    it.product_code ||
    it.codigo_fiscal ||
    it.codigo ||
    it.code ||
    it.barcode ||
    (it.product_id ? productCodes?.[it.product_id] : "") ||
    "—";

  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  let y = 14;

  // ---------- Cabeçalho ----------
  doc.setFillColor(r, g, b);
  doc.rect(0, 0, pageW, 30, "F");

  if (settings.logo_url) {
    const dataUrl = await loadImage(settings.logo_url);
    if (dataUrl) {
      try {
        doc.addImage(dataUrl, "PNG", margin, 6, 26, 18, undefined, "FAST");
      } catch {
        /* logo inválido — segue sem */
      }
    }
  }

  const headerX = settings.logo_url ? margin + 30 : margin;
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(String(company.nome_fantasia || company.razao_social || "Proposta Comercial"), headerX, 13);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  const headerLines = [
    company.razao_social && company.razao_social !== company.nome_fantasia ? company.razao_social : "",
    [company.cnpj && `CNPJ: ${company.cnpj}`, company.inscricao_estadual && `IE: ${company.inscricao_estadual}`]
      .filter(Boolean)
      .join("  ·  "),
    company.endereco || "",
    [company.telefone, company.email, company.site].filter(Boolean).join("  ·  "),
  ].filter(Boolean);
  headerLines.forEach((line, i) => doc.text(String(line), headerX, 18 + i * 3.6));

  y = 38;
  doc.setTextColor(30, 30, 30);

  // ---------- Identificação ----------
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(`COTAÇÃO ${quote.quote_number || ""}`, margin, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const status = QUOTE_STATUS_LABELS[(quote.status as QuoteStatus) || "rascunho"] || quote.status;
  doc.text(
    [
      `Emissão: ${fmtDate(quote.created_at)}`,
      `Validade: ${fmtDate(quote.validity_date)}`,
      `Vendedor: ${quote.salesperson_name || "—"}`,
      `Status: ${status}`,
    ].join("     "),
    margin,
    y + 6,
  );
  y += 14;

  // ---------- Cliente ----------
  autoTable(doc, {
    startY: y,
    theme: "grid",
    styles: { fontSize: 8.5, cellPadding: 2 },
    headStyles: { fillColor: [r, g, b], textColor: 255, fontStyle: "bold" },
    head: [["Dados do cliente", ""]],
    body: [
      ["Nome / Razão social", quote.customer_name || "—"],
      ["CPF / CNPJ", quote.customer_document || "—"],
      ["Endereço", quote.customer_address || "—"],
      ["Telefone", quote.customer_phone || "—"],
      ["E-mail", quote.customer_email || "—"],
      ["Contato", quote.customer_contact || "—"],
    ].filter((row) => !simple || row[1] !== "—"),
    columnStyles: { 0: { cellWidth: 42, fontStyle: "bold" } },
    margin: { left: margin, right: margin },
  });
  y = (doc as any).lastAutoTable.finalY + 6;

  // ---------- Produtos ----------
  const showOrigin = !!settings.show_stock_origin;
  const groupByUnit = !!data.groupByUnit;

  const renderTable = (tableItems: any[], startY: number, title?: string) => {
    if (title) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(r, g, b);
      doc.text(title, margin, startY - 2);
      doc.setTextColor(30, 30, 30);
    }

    const head = [
      ["Código", "Descrição", "Unidade", "Un", "Qtd", "Preço unit. s/ desc.", "Preço unit. c/ desc.", "Desc.", "Total s/ desc.", "Total c/ desc."].concat(
        showOrigin ? ["Origem"] : [],
      ),
    ];
    const body = tableItems.map((it: any) => {
      const code = itemCode(it);
      const row = [
        code,
        it.product_name,
        formatUnitLabel(it, it.source_warehouse_name || "—"),
        it.unit || "un",
        String(Number(it.quantity)),
        formatMoney(it.unit_price),
        formatMoney(quoteItemNetUnitPrice(it)),
        formatMoney(it.discount),
        formatMoney(Number(it.quantity) * Number(it.unit_price)),
        formatMoney(quoteItemNetTotal(it)),
      ];
      if (showOrigin) {
        row.push(
          [it.source_company_name, it.source_warehouse_name, it.source_location].filter(Boolean).join(" · ") || "—",
        );
      }
      return row;
    });

    autoTable(doc, {
      startY,
      theme: "striped",
      styles: { fontSize: 7, cellPadding: 1.5, overflow: "linebreak" },
      headStyles: { fillColor: [r, g, b], textColor: 255 },
      head,
      body,
      columnStyles: {
        0: { cellWidth: showOrigin ? 16 : 19 },
        1: { cellWidth: showOrigin ? 27 : 35 },
        2: { cellWidth: showOrigin ? 18 : 22 },
        3: { cellWidth: 7 },
        4: { cellWidth: 8, halign: "right" },
        5: { cellWidth: showOrigin ? 17 : 19, halign: "right" },
        6: { cellWidth: showOrigin ? 17 : 19, halign: "right" },
        7: { cellWidth: showOrigin ? 14 : 16, halign: "right" },
        8: { cellWidth: showOrigin ? 17 : 18, halign: "right" },
        9: { cellWidth: showOrigin ? 17 : 19, halign: "right" },
        ...(showOrigin ? { 10: { cellWidth: 24 } } : {}),
      },
      margin: { left: margin, right: margin },
    });

    return (doc as any).lastAutoTable.finalY;
  };

  const renderTotals = (totals: QuotePdfTotals, startY: number, totalLabel: string) => {
    autoTable(doc, {
      startY,
      theme: "plain",
      styles: { fontSize: 9, cellPadding: 1.5 },
      body: [
        ["Subtotal", formatMoney(totals.subtotal)],
        totals.discount > 0 ? ["Desconto geral", `- ${formatMoney(totals.discount)}`] : null,
        totals.freight > 0 ? ["Frete", formatMoney(totals.freight)] : null,
        totals.otherExpenses > 0 ? ["Outras despesas", formatMoney(totals.otherExpenses)] : null,
        [totalLabel, formatMoney(totals.total)],
      ].filter(Boolean) as string[][],
      columnStyles: {
        0: { halign: "right", cellWidth: pageW - margin * 2 - 40, fontStyle: "bold" },
        1: { halign: "right", cellWidth: 40 },
      },
      margin: { left: margin, right: margin },
      didParseCell: (d: any) => {
        const isTotalRow = d.row.index === (d.table.body.length - 1);
        if (isTotalRow) {
          d.cell.styles.fontStyle = "bold";
          d.cell.styles.fontSize = 11;
          d.cell.styles.textColor = [r, g, b];
        }
      },
    });
    return (doc as any).lastAutoTable.finalY;
  };

  if (groupByUnit) {
    quoteUnitGroups(items).forEach(({ label, items: groupItems }, idx) => {
      y = renderTable(groupItems, idx === 0 ? y : y + 10, label);
      y = renderTotals(quotePdfTotals(quote, groupItems), y + 2, `TOTAL — ${label}`);
    });
    y += 6;
  } else {
    y = renderTable(items, y);
    const totalLabel = data.selectedUnit ? `TOTAL — ${data.selectedUnit}` : "TOTAL GERAL";
    y = renderTotals(quotePdfTotals(quote, items), y + 6, totalLabel) + 6;
  }

  // ---------- Condições comerciais ----------
  if (!simple) {
    const conditions = [
      ["Forma de pagamento", quote.payment_method || "—"],
      ["Condição de pagamento", quote.payment_terms || "—"],
      ["Forma de entrega", quote.delivery_method || "—"],
      ["INCOTERM / Local", quote.incoterm || "—"],
      ["Prazo de entrega", quote.delivery_time || "—"],
      ["Local de entrega", quote.delivery_place || "—"],
      ["Validade da proposta", fmtDate(quote.validity_date)],
      ["Garantia", quote.warranty || settings.warranty_text || "—"],
      ["Observações", quote.notes || settings.default_notes || "—"],
      ["Informações adicionais", quote.extra_info || settings.commercial_terms || "—"],
    ];
    autoTable(doc, {
      startY: y,
      theme: "grid",
      styles: { fontSize: 8.5, cellPadding: 2 },
      headStyles: { fillColor: [r, g, b], textColor: 255 },
      head: [["Condições comerciais", ""]],
      body: conditions,
      columnStyles: { 0: { cellWidth: 46, fontStyle: "bold" } },
      margin: { left: margin, right: margin },
    });
    y = (doc as any).lastAutoTable.finalY + 8;
  }

  // ---------- Rodapé ----------
  const pageH = doc.internal.pageSize.getHeight();
  if (y > pageH - 50) {
    doc.addPage();
    y = 20;
  }

  if (!simple && settings.show_bank_data && settings.bank_data) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text("Dados bancários", margin, y);
    doc.setFont("helvetica", "normal");
    doc.text(doc.splitTextToSize(String(settings.bank_data), pageW - margin * 2), margin, y + 4);
    y += 14;
  }

  if (settings.show_signature !== false) {
    const half = (pageW - margin * 2 - 10) / 2;
    doc.setDrawColor(140);
    doc.line(margin, y + 12, margin + half, y + 12);
    doc.line(margin + half + 10, y + 12, margin + half * 2 + 10, y + 12);
    doc.setFontSize(8);
    doc.setTextColor(90);
    doc.text(`Vendedor: ${quote.salesperson_name || ""}`, margin, y + 16);
    doc.text("Aceite do cliente / Data", margin + half + 10, y + 16);
    y += 22;
  }

  doc.setFontSize(7.5);
  doc.setTextColor(120);
  const footer =
    settings.footer_text ||
    "Proposta sujeita à disponibilidade de estoque e à confirmação de preços na data do fechamento.";
  doc.text(doc.splitTextToSize(footer, pageW - margin * 2), margin, pageH - 12);

  return doc;
}

export async function downloadQuotePdf(data: QuotePdfData) {
  const doc = await buildQuotePdf(data);
  doc.save(`${data.quote.quote_number || "cotacao"}.pdf`);
}

export async function quotePdfBlobUrl(data: QuotePdfData): Promise<string> {
  const doc = await buildQuotePdf(data);
  return doc.output("bloburl") as unknown as string;
}
