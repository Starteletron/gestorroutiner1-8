import { describe, expect, it } from "vitest";
import { countsAsMovement, issuedKind, manualKind, monthBounds, movementSummary, sefazKind } from "./fiscal-movement";

const K = (n: number) => String(n).padStart(44, "0");

describe("Movimentação de notas da empresa", () => {
  it("classifica compra, venda de comércio e serviço", () => {
    expect(sefazKind("ENTRADA")).toBe("compras");
    expect(sefazKind("SAIDA")).toBe("vendas");
    expect(manualKind("comercio", "entrada")).toBe("compras");
    expect(manualKind("comercio", "saida")).toBe("vendas");
    expect(manualKind("servico", "saida")).toBe("servicos_prestados");
    expect(manualKind("servico", "entrada")).toBe("servicos_tomados");
    expect(manualKind(null, null)).toBe("outras");
    expect(issuedKind("serviceInvoice")).toBe("servicos_prestados");
    expect(issuedKind("NF-e")).toBe("vendas");
  });

  it("não conta notas canceladas ou rejeitadas", () => {
    expect(countsAsMovement("autorizada")).toBe(true);
    expect(countsAsMovement("authorized")).toBe(true);
    expect(countsAsMovement("canceled")).toBe(false);
    expect(countsAsMovement("cancelada")).toBe(false);
    expect(countsAsMovement("rejected")).toBe(false);
  });

  it("conta por tipo e não repete a mesma chave de acesso", () => {
    const s = movementSummary([
      { key: K(1), kind: "compras", value: 100 },
      { key: K(1), kind: "compras", value: 100 },
      { key: K(2), kind: "vendas", value: "50.5" },
      { key: null, kind: "servicos_prestados", value: 798 },
      { key: null, kind: "servicos_prestados", value: 200 },
    ]);
    expect(s.total).toBe(4);
    expect(s.byKind.compras).toEqual({ count: 1, value: 100 });
    expect(s.byKind.vendas).toEqual({ count: 1, value: 50.5 });
    expect(s.byKind.servicos_prestados).toEqual({ count: 2, value: 998 });
    expect(s.value).toBe(1148.5);
    expect(movementSummary([]).total).toBe(0);
  });

  it("usa o mês inteiro em Brasília, inclusive na virada do ano", () => {
    expect(monthBounds("2026-12")).toEqual({ start: "2026-12-01T00:00:00-03:00", end: "2027-01-01T00:00:00-03:00" });
    expect(monthBounds("2026-02").end).toBe("2026-03-01T00:00:00-03:00");
  });
});
