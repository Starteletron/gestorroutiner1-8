import type ExcelJS from "exceljs";
import { formatUnitLabel, QUOTE_STATUS_LABELS, type QuoteStatus } from "@/lib/quotes";
import type { QuotePdfData } from "@/lib/quote-pdf";

function fmtDate(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value.length <= 10 ? `${value}T12:00:00` : value);
  return isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
}

function toArgb(hex?: string | null, fallback = "1E3A5F"): string {
  const clean = String(hex || "").replace("#", "").trim();
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  return /^[0-9a-fA-F]{6}$/.test(full) ? `FF${full.toUpperCase()}` : `FF${fallback}`;
}

const MONEY = 'R$ #,##0.00;[Red]-R$ #,##0.00';

/** Gera a planilha (.xlsx) colorida da cotação com abas de resumo e itens. */
export async function buildQuoteWorkbook(data: QuotePdfData): Promise<ExcelJS.Workbook> {
  const { default: ExcelJS } = await import("exceljs");
  const { quote, items, company, settings, productCodes } = data;
  const showOrigin = !!settings?.show_stock_origin;
  const primary = toArgb(settings?.primary_color);

  const itemCode = (it: any) =>
    it.sku ||
    it.product_code ||
    it.codigo_fiscal ||
    it.codigo ||
    it.code ||
    it.barcode ||
    (it.product_id ? productCodes?.[it.product_id] : "") ||
    "";

  const wb = new ExcelJS.Workbook();
  wb.creator = company?.nome_fantasia || company?.razao_social || "Cotação";
  wb.created = new Date();

  // ---------------- Resumo ----------------
  const resumo = wb.addWorksheet("Resumo", {
    properties: { defaultRowHeight: 18 },
    views: [{ showGridLines: false }],
  });
  resumo.columns = [{ width: 28 }, { width: 62 }];

  const title = resumo.addRow([`COTAÇÃO ${quote.quote_number || ""}`, ""]);
  resumo.mergeCells(title.number, 1, title.number, 2);
  title.height = 26;
  title.getCell(1).font = { name: "Arial", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
  title.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: primary } };
  title.getCell(1).alignment = { vertical: "middle", horizontal: "center" };

  const addSection = (label: string) => {
    const r = resumo.addRow([label, ""]);
    resumo.mergeCells(r.number, 1, r.number, 2);
    r.getCell(1).font = { name: "Arial", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    r.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: primary } };
  };

  const addField = (label: string, value: any, money = false) => {
    const r = resumo.addRow([label, value ?? ""]);
    r.getCell(1).font = { name: "Arial", size: 10, bold: true };
    r.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF2F4F7" } };
    r.getCell(2).font = { name: "Arial", size: 10 };
    if (money) {
      r.getCell(2).numFmt = MONEY;
      r.getCell(2).alignment = { horizontal: "right" };
    }
    ["left", "right", "top", "bottom"].forEach((side) => {
      (r.getCell(1).border as any) = { ...(r.getCell(1).border || {}), [side]: { style: "thin", color: { argb: "FFD9D9D9" } } };
      (r.getCell(2).border as any) = { ...(r.getCell(2).border || {}), [side]: { style: "thin", color: { argb: "FFD9D9D9" } } };
    });
    return r;
  };

  addSection("Dados da cotação");
  addField("Status", QUOTE_STATUS_LABELS[(quote.status as QuoteStatus) || "rascunho"] || quote.status || "");
  addField("Emissão", fmtDate(quote.created_at));
  addField("Validade", fmtDate(quote.validity_date));
  addField("Vendedor", quote.salesperson_name || "");

  addSection("Empresa");
  addField("Empresa", company?.nome_fantasia || company?.razao_social || "");
  addField("CNPJ", company?.cnpj || "");
  addField("Endereço", company?.endereco || "");
  addField("Contato", [company?.telefone, company?.email].filter(Boolean).join(" · "));

  addSection("Cliente");
  addField("Cliente", quote.customer_name || "");
  addField("Documento", quote.customer_document || "");
  addField("E-mail", quote.customer_email || "");
  addField("Telefone", quote.customer_phone || "");
  addField("Endereço", quote.customer_address || "");

  if (data.groupByUnit) {
    const groups: Record<string, number> = {};
    items.forEach((it: any) => {
      const label = formatUnitLabel(it, "Matriz");
      groups[label] = (groups[label] || 0) + (Number(it.total) || 0);
    });
    addSection("Subtotal por filial");
    Object.entries(groups).forEach(([label, value]) => addField(label, value, true));
  }

  addSection("Totais");
  addField("Subtotal", Number(quote.subtotal) || 0, true);
  addField("Desconto", Number(quote.discount || 0), true);
  addField("Frete", Number(quote.freight) || 0, true);
  addField("Outras despesas", Number(quote.other_expenses) || 0, true);
  const totalRow = addField("TOTAL GERAL", Number(quote.total) || 0, true);
  totalRow.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2CC" } };
  totalRow.getCell(2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF2CC" } };
  totalRow.getCell(2).font = { name: "Arial", size: 12, bold: true, color: { argb: primary } };


  addSection("Condições comerciais");
  addField("Forma de pagamento", quote.payment_method || "");
  addField("Condição de pagamento", quote.payment_terms || "");
  addField("Forma de entrega", quote.delivery_method || "");
  addField("INCOTERM / Local", quote.incoterm || "");
  addField("Prazo de entrega", quote.delivery_time || "");
  addField("Local de entrega", quote.delivery_place || "");
  addField("Garantia", quote.warranty || settings?.warranty_text || "");
  addField("Observações", quote.notes || settings?.default_notes || "");
  addField("Informações adicionais", quote.extra_info || settings?.commercial_terms || "");

  // ---------------- Itens ----------------
  const sheet = wb.addWorksheet("Itens", { views: [{ state: "frozen", ySplit: 1, showGridLines: false }] });
  const headers = ["#", "Código", "Descrição", "Unidade", "Un", "Qtd", "Preço unitário", "Desconto", "Total"];
  if (showOrigin) headers.push("Origem");
  sheet.columns = [
    { width: 5 },
    { width: 18 },
    { width: 52 },
    { width: 26 },
    { width: 7 },
    { width: 9 },
    { width: 16 },
    { width: 14 },
    { width: 16 },
    ...(showOrigin ? [{ width: 34 }] : []),
  ] as any;

  const headRow = sheet.addRow(headers);
  headRow.height = 22;
  headRow.eachCell((cell) => {
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: primary } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = { bottom: { style: "thin", color: { argb: "FFBFBFBF" } } };
  });

  items.forEach((it: any, i: number) => {
    const values: any[] = [
      i + 1,
      itemCode(it),
      it.product_name || "",
      formatUnitLabel(it, ""),
      it.unit || "un",
      Number(it.quantity) || 0,
      Number(it.unit_price) || 0,
      Number(it.discount) || 0,
      Number(it.total) || 0,
    ];
    if (showOrigin) {
      values.push(
        [it.source_company_name, it.source_warehouse_name, it.source_location].filter(Boolean).join(" · ") || "",
      );
    }
    const row = sheet.addRow(values);
    const zebra = i % 2 === 1;
    row.eachCell((cell, col) => {
      cell.font = { name: "Arial", size: 10 };
      if (zebra) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF7F9FC" } };
      cell.border = { bottom: { style: "hair", color: { argb: "FFE0E0E0" } } };
      if (col >= 7 && col <= 9) {
        cell.numFmt = MONEY;
        cell.alignment = { horizontal: "right" };
      }
      if (col === 1 || col === 5 || col === 6) cell.alignment = { horizontal: "center" };
      if (col === 4) cell.font = { name: "Arial", size: 10, color: { argb: "FF1F6F43" }, bold: true };
    });
  });

  const first = 2;
  const last = sheet.rowCount;
  const totals = sheet.addRow([
    "",
    "",
    "TOTAL",
    "",
    "",
    items.length ? { formula: `SUM(F${first}:F${last})` } : 0,
    "",
    items.length ? { formula: `SUM(H${first}:H${last})` } : 0,
    items.length ? { formula: `SUM(I${first}:I${last})` } : 0,
  ]);
  totals.eachCell((cell, col) => {
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: primary } };
    if (col >= 7 && col <= 9) {
      cell.numFmt = MONEY;
      cell.alignment = { horizontal: "right" };
    }
    if (col === 6) cell.alignment = { horizontal: "center" };
  });

  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };

  return wb;
}

/** Faz o download da planilha da cotação. */
export async function downloadQuoteXlsx(data: QuotePdfData): Promise<void> {
  const wb = await buildQuoteWorkbook(data);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Cotacao-${data.quote?.quote_number || "sem-numero"}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
