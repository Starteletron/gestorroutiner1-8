import { formatUnitLabel } from "@/lib/quotes";

export interface QuotePdfTotals {
  subtotal: number;
  discount: number;
  freight: number;
  otherExpenses: number;
  total: number;
}

function amount(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Total líquido salvo no item; o fallback atende registros antigos sem total. */
export function quoteItemNetTotal(item: any): number {
  if (item?.total !== null && item?.total !== undefined && item?.total !== "") {
    return amount(item.total);
  }
  const gross = amount(item?.quantity) * amount(item?.unit_price);
  return Math.max(0, gross - amount(item?.discount));
}

/** Preço de uma unidade já considerando o desconto total da linha. */
export function quoteItemNetUnitPrice(item: any): number {
  const quantity = amount(item?.quantity);
  return quantity > 0 ? quoteItemNetTotal(item) / quantity : 0;
}

/**
 * Totais do recorte impresso. Desconto, frete e despesas da cotação são
 * rateados pelo subtotal quando somente uma unidade aparece no documento.
 */
export function quotePdfTotals(quote: any, items: any[]): QuotePdfTotals {
  const subtotal = items.reduce((sum, item) => sum + quoteItemNetTotal(item), 0);
  const quoteSubtotal = amount(quote?.subtotal);
  const isCompleteQuote = quoteSubtotal <= 0 || Math.abs(subtotal - quoteSubtotal) < 0.0001;
  const ratio = isCompleteQuote
    ? 1
    : Math.min(1, Math.max(0, subtotal / quoteSubtotal));
  const discount = amount(quote?.discount) * ratio;
  const freight = amount(quote?.freight) * ratio;
  const otherExpenses = amount(quote?.other_expenses) * ratio;

  return {
    subtotal,
    discount,
    freight,
    otherExpenses,
    total: Math.max(0, subtotal - discount + freight + otherExpenses),
  };
}

/** Agrupa sem alterar a ordem original dos itens da cotação. */
export function quoteUnitGroups(items: any[]): Array<{ label: string; items: any[] }> {
  const groups = new Map<string, any[]>();
  items.forEach((item) => {
    const label = formatUnitLabel(item, "Matriz");
    groups.set(label, [...(groups.get(label) || []), item]);
  });
  return Array.from(groups, ([label, groupItems]) => ({ label, items: groupItems }));
}
