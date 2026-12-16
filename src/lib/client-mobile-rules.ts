// Regras de apresentação das telas de celular da área do cliente.

export type InvoiceStatusGroup = "authorized" | "pending" | "canceled";

/** Agrupa o status da nota nos três cartões do celular: autorizadas, pendentes e canceladas. */
export function invoiceStatusGroup(status: unknown): InvoiceStatusGroup {
  const s = String(status ?? "").toLowerCase();
  if (s === "authorized" || s === "approved") return "authorized";
  if (s === "canceled" || s === "cancelled") return "canceled";
  return "pending";
}

export type TaxRowStatus = "overdue" | "upcoming" | "ok";

export interface TaxOpenGuide { taxId: string; dueDate: Date; isOverdue: boolean; amount: number }

export interface TaxRowSummary { status: TaxRowStatus; openCount: number; openValue: number; nextDue: Date | null }

/** Resume as guias em aberto de um imposto: vencido se alguma venceu, a vencer se há guia aberta, em dia caso contrário. */
export function taxRowSummary(taxId: string, openGuides: TaxOpenGuide[]): TaxRowSummary {
  const mine = openGuides.filter(g => g.taxId === taxId);
  if (mine.length === 0) return { status: "ok", openCount: 0, openValue: 0, nextDue: null };
  const nextDue = mine.reduce((min, g) => (g.dueDate < min ? g.dueDate : min), mine[0].dueDate);
  return {
    status: mine.some(g => g.isOverdue) ? "overdue" : "upcoming",
    openCount: mine.length,
    openValue: mine.reduce((sum, g) => sum + (Number(g.amount) || 0), 0),
    nextDue,
  };
}

/** Divide os produtos de uma unidade para o gráfico de indicadores do armazém. */
export function stockBreakdown(products: Array<{ stock_quantity?: number | null }>) {
  let inStock = 0, low = 0, out = 0, other = 0;
  products.forEach(p => {
    const q = Number(p.stock_quantity || 0);
    if (q > 5) inStock++;
    else if (q > 0) low++;
    else if (q === 0) out++;
    else other++;
  });
  return { inStock, low, out, other, total: products.length };
}
