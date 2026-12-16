import { describe, expect, it } from "vitest";
import { contractForServices } from "./receivable-contracts";

const items = [
  { contract_id: "secretaria", service_catalog_id: "sec-p" },
  { contract_id: "max", service_catalog_id: "max-americana" },
  { contract_id: "viver", service_catalog_id: "iv-p" },
];
describe("unificação pelo serviço do contrato", () => {
  it("direciona cada serviço ao seu respectivo contrato", () => {
    expect(contractForServices(["sec-p"], items)).toBe("secretaria");
    expect(contractForServices(["max-americana"], items)).toBe("max");
    expect(contractForServices(["iv-p"], items)).toBe("viver");
  });
  it("não unifica lavagem avulsa ou serviço ausente do contrato", () => {
    expect(contractForServices(["avulsa"], items)).toBeNull();
    expect(contractForServices(["sec-geral"], items)).toBeNull();
  });
  it("não leva serviços avulsos junto com serviço contratado", () => {
    expect(contractForServices(["sec-p", "avulsa"], items)).toBeNull();
    expect(contractForServices(["sec-p", null], items)).toBeNull();
  });
  it("mantém separado quando não há itens ou há dois contratos possíveis", () => {
    expect(contractForServices([], items)).toBeNull();
    expect(contractForServices(["sec-p"], [...items, { contract_id: "outro", service_catalog_id: "sec-p" }])).toBeNull();
    expect(contractForServices(["sec-p", "max-americana"], items)).toBeNull();
  });
});