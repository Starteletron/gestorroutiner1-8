import { describe, expect, it } from "vitest";
import { invoiceStatusGroup, stockBreakdown, taxRowSummary } from "./client-mobile-rules";

describe("telas de celular da área do cliente", () => {
  it("agrupa o status das notas em autorizadas, canceladas e pendentes", () => {
    expect(invoiceStatusGroup("Approved")).toBe("authorized");
    expect(invoiceStatusGroup("cancelled")).toBe("canceled");
    expect(invoiceStatusGroup("processing")).toBe("pending");
    expect(invoiceStatusGroup("rejected")).toBe("pending");
  });

  it("marca o imposto como vencido, a vencer ou em dia pelas guias em aberto", () => {
    const guides = [
      { taxId: "das", dueDate: new Date(2026, 10, 20), isOverdue: true, amount: 380.5 },
      { taxId: "das", dueDate: new Date(2026, 11, 20), isOverdue: false, amount: 100 },
      { taxId: "fgts", dueDate: new Date(2026, 11, 7), isOverdue: false, amount: 1240 },
    ];
    expect(taxRowSummary("das", guides)).toEqual({ status: "overdue", openCount: 2, openValue: 480.5, nextDue: new Date(2026, 10, 20) });
    expect(taxRowSummary("fgts", guides).status).toBe("upcoming");
    expect(taxRowSummary("inss", guides)).toEqual({ status: "ok", openCount: 0, openValue: 0, nextDue: null });
  });

  it("separa os produtos em estoque, estoque baixo, sem estoque e outros", () => {
    expect(stockBreakdown([{ stock_quantity: 10 }, { stock_quantity: 5 }, { stock_quantity: 0 }, { stock_quantity: null }, { stock_quantity: -2 }]))
      .toEqual({ inStock: 1, low: 1, out: 2, other: 1, total: 5 });
  });
});
