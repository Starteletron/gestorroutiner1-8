import { describe, expect, it } from "vitest";
import { confirmedContractServices, contractForServices } from "./receivable-contracts";

const items = [
  { contract_id: "secretaria", service_catalog_id: "sec-p" },
  { contract_id: "max", service_catalog_id: "max-americana" },
  { contract_id: "viver", service_catalog_id: "iv-p" },
];
describe("unificação pelo serviço do contrato", () => {
  it("inclui apenas o serviço legado confirmado da Secretaria, na empresa correta", () => {
    const contract = { id: "aa83cea3-fdb4-433b-affe-d07f6abb858a", company_id: "38620135-9369-4fe4-a1bd-6ad047ccfee7" };
    const confirmed = confirmedContractServices([contract]);
    expect(contractForServices(["458b7af8-bc01-4633-a256-62513d29e295"], confirmed)).toBe(contract.id);
    expect(contractForServices(["ae32a185-3d5a-4269-9aca-2867bf4acbfe"], confirmed)).toBeNull();
    expect(contractForServices(["e317c294-592d-4a34-9899-d492745acf23"], confirmed)).toBeNull();
    expect(confirmedContractServices([{ ...contract, company_id: "outra" }])).toEqual([]);
    expect(confirmedContractServices([])).toEqual([]);
  });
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