import { describe, expect, it } from "vitest";
import { readExpensePaymentSplits } from "./expense-payment-splits";

describe("readExpensePaymentSplits", () => {
  it("preserva as formas e os valores registrados", () => {
    const parts = [{ method: "pix", amount: 30 }, { method: "dinheiro", amount: 20 }];
    expect(readExpensePaymentSplits(parts)).toEqual(parts);
  });

  it("aceita ausência de detalhes e rejeita JSON que não seja uma lista", () => {
    expect(readExpensePaymentSplits(null)).toBeNull();
    expect(readExpensePaymentSplits({ method: "pix", amount: 30 })).toBeNull();
  });

  it("descarta partes incompatíveis sem alterar os valores válidos", () => {
    expect(readExpensePaymentSplits([null, "pix", { method: "pix", amount: "30" },
      { method: "dinheiro", amount: 20 }])).toEqual([{ method: "dinheiro", amount: 20 }]);
  });
});