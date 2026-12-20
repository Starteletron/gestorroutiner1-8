import { describe, expect, it } from "vitest";
import { countsAsMovement, issuedKind, manualKind, monthBounds, monthLabel, movementSummary, previousMonth, sefazKind } from "./fiscal-movement";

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

  it("confere sempre a competência anterior à competência trabalhada", () => {
    expect(previousMonth("2026-12")).toBe("2026-11");
    expect(previousMonth("2026-11")).toBe("2026-10");
    expect(previousMonth("2026-10")).toBe("2026-09");
    expect(previousMonth("2027-01")).toBe("2026-12");
    expect(previousMonth("2027-02")).toBe("2027-01");
    expect(monthLabel("2026-11")).toBe("Novembro/2026");
    expect(monthLabel("2026-12")).toBe("Dezembro/2026");
  });
});

import { filterInvoiceRows, mergeInvoiceRows, monthRange, type InvoiceRow } from "./fiscal-movement";

const row = (p: Partial<InvoiceRow>): InvoiceRow => ({
  id: "x", source: "sefaz", kind: "compras", date: "2026-10-05", number: "1", doc: "NF-e", party: null, key: null, value: 0, file: null, ...p,
});

describe("Histórico de notas da empresa", () => {
  it("monta o período em meses, mesmo com as datas invertidas", () => {
    expect(monthRange("2026-10", "2026-12")).toMatchObject({ startDate: "2026-10-01", endExclusive: "2027-01-01" });
    expect(monthRange("2026-12", "2026-10")).toMatchObject({ from: "2026-10", to: "2026-12" });
  });

  it("não repete a mesma nota vinda de duas fontes e mostra a mais recente primeiro", () => {
    const merged = mergeInvoiceRows([
      row({ id: "a", key: K(1), date: "2026-10-05" }),
      row({ id: "b", key: K(1), source: "recebida", date: "2026-10-05" }),
      row({ id: "c", key: null, source: "anexada", kind: "servicos_prestados", date: "2026-12-11" }),
    ]);
    expect(merged.map((r) => r.id)).toEqual(["c", "a"]);
  });

  it("filtra por compras, vendas, serviços e busca por nome, número ou chave", () => {
    const rows = [
      row({ id: "a", kind: "compras", party: "ARMAZÉM MATEUS", number: "209415", key: K(77) }),
      row({ id: "b", kind: "vendas", party: "João", number: "53" }),
      row({ id: "c", kind: "servicos_prestados", party: "Prefeitura", number: "14", doc: "NFS-e" }),
      row({ id: "d", kind: "servicos_tomados", party: "Contador", number: "9" }),
    ];
    expect(filterInvoiceRows(rows, { kind: "compras" }).map((r) => r.id)).toEqual(["a"]);
    expect(filterInvoiceRows(rows, { kind: "vendas" }).map((r) => r.id)).toEqual(["b"]);
    expect(filterInvoiceRows(rows, { kind: "servicos" }).map((r) => r.id)).toEqual(["c", "d"]);
    expect(filterInvoiceRows(rows, { q: "armazem" }).map((r) => r.id)).toEqual(["a"]);
    expect(filterInvoiceRows(rows, { q: "joao" }).map((r) => r.id)).toEqual(["b"]);
    expect(filterInvoiceRows(rows, { q: "209415" }).map((r) => r.id)).toEqual(["a"]);
    expect(filterInvoiceRows(rows, { q: "0077" }).map((r) => r.id)).toEqual(["a"]);
  });
});
