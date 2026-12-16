import { describe, expect, it } from "vitest";
import { customerSearchText, matchesCustomerSearch, mergeCustomers } from "./customer-search";

const joao = customerSearchText({ nome: "João  da Conceição", cpf_cnpj: "123.456.789-09", telefone: "(98) 98852-2113", endereco_cidade: "São Luís", endereco_uf: "MA" });

describe("Busca de clientes no PDV", () => {
  it("acha o cliente com ou sem acento, maiúscula e espaço extra", () => {
    expect(matchesCustomerSearch(joao, "joao")).toBe(true);
    expect(matchesCustomerSearch(joao, "JOÃO")).toBe(true);
    expect(matchesCustomerSearch(joao, "conceicao")).toBe(true);
    expect(matchesCustomerSearch(joao, "joão da conceição")).toBe(true);
    expect(matchesCustomerSearch(joao, "sao luis")).toBe(true);
    expect(matchesCustomerSearch(customerSearchText({ nome: "Marcio Gomes" }), "márcio")).toBe(true);
  });

  it("acha por palavras em qualquer ordem e por parte do nome", () => {
    expect(matchesCustomerSearch(joao, "conceicao joao")).toBe(true);
    expect(matchesCustomerSearch(joao, "joao conc")).toBe(true);
    expect(matchesCustomerSearch(joao, "joao pereira")).toBe(false);
  });

  it("acha por CPF/CNPJ e telefone com ou sem pontuação", () => {
    expect(matchesCustomerSearch(joao, "12345678909")).toBe(true);
    expect(matchesCustomerSearch(joao, "123.456")).toBe(true);
    expect(matchesCustomerSearch(joao, "988522113")).toBe(true);
    expect(matchesCustomerSearch(joao, "98852-2113")).toBe(true);
    expect(matchesCustomerSearch(joao, "99999")).toBe(false);
  });

  it("inclui o cadastro de nota de serviço que não existe no PDV, sem repetir quem já existe", () => {
    const pdv = [{ id: "1", nome: "Zeca", cpf_cnpj: "111.111.111-11" }, { id: "2", nome: "Ana", cpf_cnpj: null }];
    const tom = [
      { id: "tomador_a", nome: "ZECA LTDA", cpf_cnpj: "11111111111" },
      { id: "tomador_b", nome: "ana", cpf_cnpj: null },
      { id: "tomador_c", nome: "Márcio Gomes", cpf_cnpj: null },
    ];
    expect(mergeCustomers(pdv, tom).map((c) => c.id)).toEqual(["2", "tomador_c", "1"]);
  });
});
