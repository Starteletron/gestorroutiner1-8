import { describe, expect, it } from "vitest";
import {
  canResend, competenciaLabel, documentTotals, fillTemplate, filterDocuments, messageOrigin, messageTotals,
  monthToCompetencia, sefazQueryError, sefazQueryRequests, templateVariables,
} from "./central-rules";

describe("Central SEFAZ", () => {
  it("monta um pedido ao robô por operação, com a competência em MMAAAA", () => {
    const form = { companyId: "c1", cnpj: "62.100.089/0001-15", month: "2026-10", consultas: ["SAIDA", "ENTRADA"] as const, documento: "NFE" as const };
    expect(sefazQueryRequests({ ...form, consultas: [...form.consultas] })).toEqual([
      { company_id: "c1", cnpj: "62100089000115", competencia: "102026", consulta: "ENTRADA", documento: "NFE", formato: "ZIP" },
      { company_id: "c1", cnpj: "62100089000115", competencia: "102026", consulta: "SAIDA", documento: "NFE", formato: "ZIP" },
    ]);
  });

  it("não aciona o robô sem empresa, mês válido ou operação", () => {
    const ok = { companyId: "c1", cnpj: "62100089000115", month: "2026-11", consultas: ["ENTRADA" as const], documento: "NFCE" as const };
    expect(sefazQueryError(ok, "2026-12-17")).toBeNull();
    expect(sefazQueryError({ ...ok, companyId: "" }, "2026-12-17")).toMatch(/empresa/i);
    expect(sefazQueryError({ ...ok, cnpj: "123" }, "2026-12-17")).toMatch(/CNPJ/);
    expect(sefazQueryError({ ...ok, month: "2027-01" }, "2026-12-17")).toMatch(/ainda não começou/);
    expect(sefazQueryError({ ...ok, consultas: [] }, "2026-12-17")).toMatch(/Entrada/);
  });

  it("lê a competência no formato da SEFAZ (MMAAAA)", () => {
    expect(competenciaLabel("122026")).toBe("12/2026");
    expect(monthToCompetencia("2026-12")).toBe("122026");
    expect(monthToCompetencia("")).toBeNull();
  });

  it("soma entradas e saídas separadamente", () => {
    const docs = [
      { operation: "SAIDA", total: 18468 }, { operation: "SAIDA", total: "1754.68" }, { operation: "ENTRADA", total: 1823.37 },
    ];
    expect(documentTotals(docs)).toEqual({ count: 3, entradas: 1823.37, saidas: 20222.68, nEntradas: 1, nSaidas: 2 });
  });

  it("filtra por operação, modelo, nome sem acento e chave", () => {
    const docs = [
      { operation: "SAIDA", model: "55", invoice_number: "53", issuer_name: "SKYLINK LTDA", receiver_name: "Agropecuária PG", access_key: "2126125555" },
      { operation: "ENTRADA", model: "55", invoice_number: "209415", issuer_name: "ARMAZEM MATEUS", receiver_name: "JOSEILSON", access_key: "2126129999" },
      { operation: "SAIDA", model: "65", invoice_number: "7", issuer_name: "SKYLINK LTDA", receiver_name: null, access_key: "2126121111" },
    ];
    expect(filterDocuments(docs, { operation: "ENTRADA" })).toHaveLength(1);
    expect(filterDocuments(docs, { model: "65" })).toHaveLength(1);
    expect(filterDocuments(docs, { q: "agropecuaria" })).toHaveLength(1);
    expect(filterDocuments(docs, { q: "9999" })[0].invoice_number).toBe("209415");
  });
});

describe("Central de Mensagens", () => {
  it("identifica a origem da mensagem", () => {
    expect(messageOrigin("cobranca:89595727:2026-12", "Olá")).toBe("honorarios");
    expect(messageOrigin("tax:68e6f768", "Olá")).toBe("guia");
    expect(messageOrigin("installment:1", "Olá")).toBe("parcelamento");
    expect(messageOrigin(null, "Olá X! Lembrete de pendência:\n\nteste")).toBe("aviso");
    expect(messageOrigin(null, "Bom dia")).toBe("outros");
  });

  it("conta lidas como entregues e separa falhas e pendentes", () => {
    const list = [{ status: "read" }, { status: "delivered" }, { status: "failed" }, { status: "sent" }, { status: "manual_pending" }];
    expect(messageTotals(list)).toEqual({ total: 5, delivered: 2, read: 1, failed: 1, waiting: 2 });
  });

  it("só permite reenviar texto que falhou ou ficou pendente", () => {
    expect(canResend({ status: "failed", message_type: "text", content: "oi" })).toBe(true);
    expect(canResend({ status: "manual_pending", message_type: "text", content: "oi" })).toBe(true);
    expect(canResend({ status: "failed", message_type: "document", content: "oi" })).toBe(false);
    expect(canResend({ status: "delivered", message_type: "text", content: "oi" })).toBe(false);
  });

  it("encontra e preenche as variáveis do modelo", () => {
    const text = "Olá, {{nome}}! Sua fatura de {{valor}} vence em {{vencimento}}. Obrigado, {{nome}}.";
    expect(templateVariables(text)).toEqual(["nome", "valor", "vencimento"]);
    expect(fillTemplate(text, { nome: "Ana", valor: "R$ 250,00" }))
      .toBe("Olá, Ana! Sua fatura de R$ 250,00 vence em {{vencimento}}. Obrigado, Ana.");
  });
});
