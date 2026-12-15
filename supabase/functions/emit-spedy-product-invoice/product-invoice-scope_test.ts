import { assertEquals } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { selectProductInvoiceItems } from "../_shared/product-invoice-scope.ts";

const mixedItems = [
  { id: "a", product_name: "Matriz", quantity: 2, total: 20, source_company_id: "matriz" },
  { id: "b", product_name: "Filial", quantity: 3, total: 30, source_company_id: "filial" },
];

Deno.test("bloqueia pedido misto sem seleção", () => {
  const result = selectProductInvoiceItems({ items: mixedItems, scope: [], issuerCompanyId: "matriz", orderCompanyId: "matriz" });
  assertEquals(result.ok, false);
});

Deno.test("seleciona somente item da emitente e rateia quantidade", () => {
  const result = selectProductInvoiceItems({
    items: mixedItems,
    scope: [{ item_id: "b", quantity: 1 }],
    issuerCompanyId: "filial",
    orderCompanyId: "matriz",
  });
  assertEquals(result.ok, true);
  if (!result.ok) return;
  assertEquals(result.items.length, 1);
  assertEquals(result.items[0].id, "b");
  assertEquals(result.items[0].quantity, 1);
  assertEquals(result.items[0].total, 10);
});

Deno.test("impede item de outra empresa e quantidade acima do saldo", () => {
  const wrongIssuer = selectProductInvoiceItems({
    items: mixedItems,
    scope: [{ item_id: "b", quantity: 1 }],
    issuerCompanyId: "matriz",
    orderCompanyId: "matriz",
  });
  assertEquals(wrongIssuer.ok, false);

  const excess = selectProductInvoiceItems({
    items: mixedItems,
    scope: [{ item_id: "a", quantity: 3 }],
    issuerCompanyId: "matriz",
    orderCompanyId: "matriz",
  });
  assertEquals(excess.ok, false);
});