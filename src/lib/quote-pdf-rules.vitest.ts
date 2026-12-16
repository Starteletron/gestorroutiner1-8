import { describe, expect, it } from "vitest";
import {
  quoteItemNetTotal,
  quoteItemNetUnitPrice,
  quotePdfTotals,
  quoteUnitGroups,
} from "./quote-pdf-rules";

describe("valores da cotação com desconto", () => {
  it("mostra o unitário e o total final já com o desconto do item", () => {
    const item = { quantity: 2, unit_price: 100, discount: 20, total: 180 };

    expect(quoteItemNetUnitPrice(item)).toBe(90);
    expect(quoteItemNetTotal(item)).toBe(180);
  });

  it("usa o total líquido salvo, sem aplicar o desconto uma segunda vez", () => {
    const item = { quantity: 3, unit_price: 80, discount: 40, total: 200 };

    expect(quoteItemNetUnitPrice(item)).toBeCloseTo(200 / 3);
    expect(quoteItemNetTotal(item)).toBe(200);
  });
});

describe("cotações separadas por matriz e filial", () => {
  const quote = { subtotal: 300, discount: 30, freight: 30, other_expenses: 0, total: 300 };
  const items = [
    { product_name: "Item matriz", quantity: 2, unit_price: 100, discount: 20, total: 180, source_company_name: "Matriz" },
    { product_name: "Item filial", quantity: 1, unit_price: 150, discount: 30, total: 120, source_company_name: "Filial", source_branch_name: "Filial Centro" },
  ];

  it("calcula somente o total da unidade filtrada, nunca o total das duas", () => {
    const filial = items.filter((item) => item.source_branch_name === "Filial Centro");

    expect(quotePdfTotals(quote, filial)).toEqual({
      subtotal: 120,
      discount: 12,
      freight: 12,
      otherExpenses: 0,
      total: 120,
    });
  });

  it("mantém totais próprios nos grupos e preserva a soma da cotação original", () => {
    const groups = quoteUnitGroups(items);
    const totals = groups.map((group) => quotePdfTotals(quote, group.items));

    expect(groups.map((group) => group.label)).toEqual(["Matriz - Matriz", "Filial - Filial Centro"]);
    expect(totals.map((value) => value.total)).toEqual([180, 120]);
    expect(totals.reduce((sum, value) => sum + value.total, 0)).toBe(quote.total);
  });
});
